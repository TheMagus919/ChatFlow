import pool from '../config/database';
import { getIO } from '../socket';
import { NotificationService } from './notificationService';
import { IncomingMessageDTO } from '../models/Message';
import { checkConversationLimit } from './conversationLimitService';

interface SendMessageDTO {
  content: string;
  customerId: number;
  conversationId: number;
  userId: number;
}

export const sendMessage = async ({
  content,
  customerId,
  conversationId,
  userId
}: SendMessageDTO) => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [conversations]: any = await connection.query(
      `
      SELECT c.id
      FROM conversations c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.customer_id
        AND cu.user_id = c.users_id
      WHERE c.id = ?
        AND c.users_id = ?
        AND c.customer_id = ?
        AND cu.user_id = ?
      LIMIT 1
      `,
      [conversationId, userId, customerId, userId]
    );

    if (!conversations.length) {
      throw new Error('CONVERSATION_NOT_FOUND');
    }

    const [result]: any = await connection.query(
      `
      INSERT INTO messages
        (content, customer_id, conversation_id, direction)
      VALUES (?, ?, ?, 'outgoing')
      `,
      [content, customerId, conversationId]
    );

    const [updateResult]: any = await connection.query(
      `
      UPDATE conversations
      SET last_message = ?, last_message_at = NOW()
      WHERE id = ? AND users_id = ?
      `,
      [content, conversationId, userId]
    );

    if (updateResult.affectedRows === 0) {
      throw new Error('CONVERSATION_UPDATE_FAILED');
    }

    await connection.commit();

    const message = {
      id: result.insertId,
      content,
      customerId,
      conversationId,
      direction: 'outgoing',
      created_at: new Date()
    };

    getIO().to(`conversation_${conversationId}`).emit(
      'new_message',
      message
    );

    return message;

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const getMessagesByConversation = async (
  conversationId: number,
  userId: number
) => {
  const [conversations]: any = await pool.query(
    `
    SELECT id
    FROM conversations
    WHERE id = ? AND users_id = ?
    LIMIT 1
    `,
    [conversationId, userId]
  );

  if (!conversations.length) {
    throw new Error('CONVERSATION_NOT_FOUND');
  }

  const [rows]: any = await pool.query(
    `
    SELECT *
    FROM messages
    WHERE conversation_id = ?
    ORDER BY created_at ASC
    `,
    [conversationId]
  );

  if (!rows.length) {
    return [];
  }

  const messageIds = rows.map((message: any) => message.id);

  const [attachments]: any = await pool.query(
    `
    SELECT
      id,
      message_id,
      original_name,
      mime_type,
      size_bytes
    FROM message_attachments
    WHERE message_id IN (?)
    ORDER BY id ASC
    `,
    [messageIds]
  );

  const attachmentsByMessage = new Map<number, any[]>();

  for (const attachment of attachments) {
    const messageId = Number(attachment.message_id);

    if (!attachmentsByMessage.has(messageId)) {
      attachmentsByMessage.set(messageId, []);
    }

    attachmentsByMessage.get(messageId)!.push({
      id: Number(attachment.id),
      messageId,
      originalName: attachment.original_name,
      mimeType: attachment.mime_type,
      sizeBytes: Number(attachment.size_bytes),
      downloadUrl: `/api/messages/attachments/${attachment.id}`
    });
  }

  return rows.map((message: any) => ({
    ...message,
    attachments:
      attachmentsByMessage.get(Number(message.id)) || []
  }));
};

export const markAsDelivered = async (
  messageId: number,
  userId: number
) => {
  const [result]: any = await pool.query(
    `
    UPDATE messages m
    INNER JOIN conversations c
      ON c.id = m.conversation_id
    SET
      m.status = 'delivered',
      m.delivered_at = NOW()
    WHERE m.id = ?
      AND c.users_id = ?
    `,
    [messageId, userId]
  );

  if (result.affectedRows === 0) {
    throw new Error('MESSAGE_NOT_FOUND');
  }

  const [messages]: any = await pool.query(
    `
    SELECT conversation_id
    FROM messages
    WHERE id = ?
    LIMIT 1
    `,
    [messageId]
  );

  if (!messages.length) {
    throw new Error('MESSAGE_NOT_FOUND');
  }

  getIO().to(`conversation_${messages[0].conversation_id}`).emit(
    'message_delivered',
    { messageId }
  );
};

export const simulateIncoming = async (
  data: IncomingMessageDTO,
  userId: number
) => {
  const content = String(data.content ?? '').trim();
  const customerIdInput = Number(data.customerId);
  const phone = typeof data.phone === 'string'
    ? data.phone.trim()
    : '';
  const name = typeof data.name === 'string'
    ? data.name.trim()
    : '';

  if (!content) {
    throw new Error('INVALID_MESSAGE_CONTENT');
  }

  if (
    (!Number.isInteger(customerIdInput) || customerIdInput <= 0) &&
    !phone
  ) {
    throw new Error('CUSTOMER_NOT_FOUND');
  }

  const connection = await pool.getConnection();

  let message: any;
  let conversationName = '';
  let customerId = 0;
  let conversationId = 0;

  try {
    await connection.beginTransaction();

    // Validar que la cuenta exista.
    const [userRows]: any = await connection.query(
      `SELECT id FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    if (!userRows.length) {
      throw new Error('USER_NOT_FOUND');
    }

    // Buscar el contacto globalmente por ID o por teléfono.
    let customerRows: any[] = [];

    if (Number.isInteger(customerIdInput) && customerIdInput > 0) {
      const [rows]: any = await connection.query(
        `
        SELECT id, name, phone
        FROM customers
        WHERE id = ?
        LIMIT 1
        `,
        [customerIdInput]
      );

      customerRows = rows;
    } else {
      const [rows]: any = await connection.query(
        `
        SELECT id, name, phone
        FROM customers
        WHERE phone = ?
        ORDER BY id ASC
        LIMIT 1
        `,
        [phone]
      );

      customerRows = rows;
    }

    // Si no existe, crear el contacto global.
    if (!customerRows.length) {
      if (!phone || !name) {
        throw new Error('CUSTOMER_NOT_FOUND');
      }

      const [insertCustomer]: any = await connection.query(
        `
        INSERT INTO customers (name, phone)
        VALUES (?, ?)
        `,
        [name, phone]
      );

      customerId = Number(insertCustomer.insertId);
      conversationName = name;

    } else {
      customerId = Number(customerRows[0].id);
      conversationName = customerRows[0].name;

      // Si se recibe un nombre más actualizado, no lo sobreescribimos
      // automáticamente: el contacto es compartido globalmente.
    }

    // Vincular el contacto con esta empresa si todavía no lo está.
    const [associationRows]: any = await connection.query(
      `
      SELECT customer_id
      FROM customer_users
      WHERE customer_id = ? AND user_id = ?
      LIMIT 1
      `,
      [customerId, userId]
    );

    if (!associationRows.length) {
      await connection.query(
        `
        INSERT INTO customer_users
          (customer_id, user_id, status)
        VALUES (?, ?, 'new')
        `,
        [customerId, userId]
      );
    }

    // Si un cliente que ya había comprado vuelve a escribir,
    // reabrimos su oportunidad comercial.
    await connection.query(
      `
      UPDATE customer_users
      SET status = 'in_conversation'
      WHERE customer_id = ?
        AND user_id = ?
        AND status = 'won'
      `,
      [customerId, userId]
    );

    // Si se indicó una conversación, debe pertenecer a esta cuenta
    // y corresponder al mismo contacto.
    if (data.conversationId) {
      const [conversationRows]: any = await connection.query(
        `
        SELECT id
        FROM conversations
        WHERE id = ?
          AND customer_id = ?
          AND users_id = ?
        LIMIT 1
        `,
        [data.conversationId, customerId, userId]
      );

      if (!conversationRows.length) {
        throw new Error('CONVERSATION_NOT_FOUND');
      }

      conversationId = Number(conversationRows[0].id);

    } else {
      const [existingRows]: any = await connection.query(
        `
        SELECT id
        FROM conversations
        WHERE customer_id = ?
          AND users_id = ?
        LIMIT 1
        `,
        [customerId, userId]
      );

      if (existingRows.length) {
        conversationId = Number(existingRows[0].id);

      } else {
        const usage = await checkConversationLimit(
          connection,
          userId
        );

        if (usage.reached) {
          throw new Error('CONVERSATION_LIMIT_REACHED');
        }

        const [conversationResult]: any = await connection.query(
          `
          INSERT INTO conversations
            (customer_id, users_id, last_message, last_message_at)
          VALUES (?, ?, ?, NOW())
          `,
          [customerId, userId, content]
        );

        conversationId = Number(conversationResult.insertId);
      }
    }

    const [messageResult]: any = await connection.query(
      `
      INSERT INTO messages
        (content, direction, status, customer_id, conversation_id)
      VALUES (?, 'incoming', 'delivered', ?, ?)
      `,
      [content, customerId, conversationId]
    );

    await connection.query(
      `
      UPDATE conversations
      SET last_message = ?, last_message_at = NOW()
      WHERE id = ? AND users_id = ?
      `,
      [content, conversationId, userId]
    );

    await connection.query(
      `
      UPDATE customers
      SET last_message_at = NOW()
      WHERE id = ?
      `,
      [customerId]
    );

    message = {
      id: Number(messageResult.insertId),
      content,
      customerId,
      conversationId,
      direction: 'incoming',
      status: 'delivered',
      created_at: new Date(),
      delivered_at: new Date()
    };

    await connection.commit();

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  // Emitir y notificar una vez confirmada la transacción.
  getIO().to(`conversation_${conversationId}`).emit(
    'new_message',
    message
  );

  const notificationService = new NotificationService();

  await notificationService.create(
    userId,
    'Nuevo mensaje',
    `${conversationName} te envió un mensaje.`,
    'message',
    customerId
  );

  return message;
};