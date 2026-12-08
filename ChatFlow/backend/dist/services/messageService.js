"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulateIncoming = exports.markAsDelivered = exports.getMessagesByConversation = exports.sendMessage = void 0;
const database_1 = __importDefault(require("../config/database"));
const socket_1 = require("../socket");
const notificationService_1 = require("./notificationService");
const conversationLimitService_1 = require("./conversationLimitService");
const sendMessage = async ({ content, customerId, conversationId, userId }) => {
    const connection = await database_1.default.getConnection();
    try {
        await connection.beginTransaction();
        const [conversations] = await connection.query(`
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
      `, [conversationId, userId, customerId, userId]);
        if (!conversations.length) {
            throw new Error('CONVERSATION_NOT_FOUND');
        }
        const [result] = await connection.query(`
      INSERT INTO messages
        (content, customer_id, conversation_id, direction)
      VALUES (?, ?, ?, 'outgoing')
      `, [content, customerId, conversationId]);
        const [updateResult] = await connection.query(`
      UPDATE conversations
      SET last_message = ?, last_message_at = NOW()
      WHERE id = ? AND users_id = ?
      `, [content, conversationId, userId]);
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
        (0, socket_1.getIO)().to(`conversation_${conversationId}`).emit('new_message', message);
        return message;
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
};
exports.sendMessage = sendMessage;
const getMessagesByConversation = async (conversationId, userId) => {
    const [conversations] = await database_1.default.query(`
    SELECT id
    FROM conversations
    WHERE id = ? AND users_id = ?
    LIMIT 1
    `, [conversationId, userId]);
    if (!conversations.length) {
        throw new Error('CONVERSATION_NOT_FOUND');
    }
    const [rows] = await database_1.default.query(`
    SELECT *
    FROM messages
    WHERE conversation_id = ?
    ORDER BY created_at ASC
    `, [conversationId]);
    if (!rows.length) {
        return [];
    }
    const messageIds = rows.map((message) => message.id);
    const [attachments] = await database_1.default.query(`
    SELECT
      id,
      message_id,
      original_name,
      mime_type,
      size_bytes
    FROM message_attachments
    WHERE message_id IN (?)
    ORDER BY id ASC
    `, [messageIds]);
    const attachmentsByMessage = new Map();
    for (const attachment of attachments) {
        const messageId = Number(attachment.message_id);
        if (!attachmentsByMessage.has(messageId)) {
            attachmentsByMessage.set(messageId, []);
        }
        attachmentsByMessage.get(messageId).push({
            id: Number(attachment.id),
            messageId,
            originalName: attachment.original_name,
            mimeType: attachment.mime_type,
            sizeBytes: Number(attachment.size_bytes),
            downloadUrl: `/api/messages/attachments/${attachment.id}`
        });
    }
    return rows.map((message) => ({
        ...message,
        attachments: attachmentsByMessage.get(Number(message.id)) || []
    }));
};
exports.getMessagesByConversation = getMessagesByConversation;
const markAsDelivered = async (messageId, userId) => {
    const [result] = await database_1.default.query(`
    UPDATE messages m
    INNER JOIN conversations c
      ON c.id = m.conversation_id
    SET
      m.status = 'delivered',
      m.delivered_at = NOW()
    WHERE m.id = ?
      AND c.users_id = ?
    `, [messageId, userId]);
    if (result.affectedRows === 0) {
        throw new Error('MESSAGE_NOT_FOUND');
    }
    const [messages] = await database_1.default.query(`
    SELECT conversation_id
    FROM messages
    WHERE id = ?
    LIMIT 1
    `, [messageId]);
    if (!messages.length) {
        throw new Error('MESSAGE_NOT_FOUND');
    }
    (0, socket_1.getIO)().to(`conversation_${messages[0].conversation_id}`).emit('message_delivered', { messageId });
};
exports.markAsDelivered = markAsDelivered;
const simulateIncoming = async (data, userId) => {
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
    if ((!Number.isInteger(customerIdInput) || customerIdInput <= 0) &&
        !phone) {
        throw new Error('CUSTOMER_NOT_FOUND');
    }
    const connection = await database_1.default.getConnection();
    let message;
    let conversationName = '';
    let customerId = 0;
    let conversationId = 0;
    try {
        await connection.beginTransaction();
        // Validar que la cuenta exista.
        const [userRows] = await connection.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [userId]);
        if (!userRows.length) {
            throw new Error('USER_NOT_FOUND');
        }
        // Buscar el contacto globalmente por ID o por teléfono.
        let customerRows = [];
        if (Number.isInteger(customerIdInput) && customerIdInput > 0) {
            const [rows] = await connection.query(`
        SELECT id, name, phone
        FROM customers
        WHERE id = ?
        LIMIT 1
        `, [customerIdInput]);
            customerRows = rows;
        }
        else {
            const [rows] = await connection.query(`
        SELECT id, name, phone
        FROM customers
        WHERE phone = ?
        ORDER BY id ASC
        LIMIT 1
        `, [phone]);
            customerRows = rows;
        }
        // Si no existe, crear el contacto global.
        if (!customerRows.length) {
            if (!phone || !name) {
                throw new Error('CUSTOMER_NOT_FOUND');
            }
            const [insertCustomer] = await connection.query(`
        INSERT INTO customers (name, phone)
        VALUES (?, ?)
        `, [name, phone]);
            customerId = Number(insertCustomer.insertId);
            conversationName = name;
        }
        else {
            customerId = Number(customerRows[0].id);
            conversationName = customerRows[0].name;
            // Si se recibe un nombre más actualizado, no lo sobreescribimos
            // automáticamente: el contacto es compartido globalmente.
        }
        // Vincular el contacto con esta empresa si todavía no lo está.
        const [associationRows] = await connection.query(`
      SELECT customer_id
      FROM customer_users
      WHERE customer_id = ? AND user_id = ?
      LIMIT 1
      `, [customerId, userId]);
        if (!associationRows.length) {
            await connection.query(`
        INSERT INTO customer_users
          (customer_id, user_id, status)
        VALUES (?, ?, 'new')
        `, [customerId, userId]);
        }
        // Si se indicó una conversación, debe pertenecer a esta cuenta
        // y corresponder al mismo contacto.
        if (data.conversationId) {
            const [conversationRows] = await connection.query(`
        SELECT id
        FROM conversations
        WHERE id = ?
          AND customer_id = ?
          AND users_id = ?
        LIMIT 1
        `, [data.conversationId, customerId, userId]);
            if (!conversationRows.length) {
                throw new Error('CONVERSATION_NOT_FOUND');
            }
            conversationId = Number(conversationRows[0].id);
        }
        else {
            const [existingRows] = await connection.query(`
        SELECT id
        FROM conversations
        WHERE customer_id = ?
          AND users_id = ?
        LIMIT 1
        `, [customerId, userId]);
            if (existingRows.length) {
                conversationId = Number(existingRows[0].id);
            }
            else {
                const usage = await (0, conversationLimitService_1.checkConversationLimit)(connection, userId);
                if (usage.reached) {
                    throw new Error('CONVERSATION_LIMIT_REACHED');
                }
                const [conversationResult] = await connection.query(`
          INSERT INTO conversations
            (customer_id, users_id, last_message, last_message_at)
          VALUES (?, ?, ?, NOW())
          `, [customerId, userId, content]);
                conversationId = Number(conversationResult.insertId);
            }
        }
        const [messageResult] = await connection.query(`
      INSERT INTO messages
        (content, direction, status, customer_id, conversation_id)
      VALUES (?, 'incoming', 'delivered', ?, ?)
      `, [content, customerId, conversationId]);
        await connection.query(`
      UPDATE conversations
      SET last_message = ?, last_message_at = NOW()
      WHERE id = ? AND users_id = ?
      `, [content, conversationId, userId]);
        await connection.query(`
      UPDATE customers
      SET last_message_at = NOW()
      WHERE id = ?
      `, [customerId]);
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
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
    // Emitir y notificar una vez confirmada la transacción.
    (0, socket_1.getIO)().to(`conversation_${conversationId}`).emit('new_message', message);
    const notificationService = new notificationService_1.NotificationService();
    await notificationService.create(userId, 'Nuevo mensaje', `${conversationName} te envió un mensaje.`, 'message', customerId);
    return message;
};
exports.simulateIncoming = simulateIncoming;
/*import pool from '../config/database';
import { getIO } from '../socket';
import { NotificationService } from './notificationService';
import { IncomingMessageDTO } from '../models/Message'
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

    // Verificar que la conversación y el cliente
    // pertenezcan al usuario autenticado.
    const [conversations]: any = await connection.query(
      `
      SELECT c.id
      FROM conversations c
      INNER JOIN customers cu
        ON cu.id = c.customer_id
      WHERE c.id = ?
        AND c.users_id = ?
        AND c.customer_id = ?
        AND cu.user_id = ?
      LIMIT 1
      `,
      [
        conversationId,
        userId,
        customerId,
        userId
      ]
    );

    if (!conversations.length) {
      throw new Error('CONVERSATION_NOT_FOUND');
    }

    // Crear mensaje.
    const [result]: any = await connection.query(
      `
      INSERT INTO messages
      (
        content,
        customer_id,
        conversation_id,
        direction
      )
      VALUES (?, ?, ?, 'outgoing')
      `,
      [
        content,
        customerId,
        conversationId
      ]
    );

    // Actualizar última actividad de la conversación.
    const [updateResult]: any = await connection.query(
      `
      UPDATE conversations
      SET
        last_message = ?,
        last_message_at = NOW()
      WHERE id = ?
        AND users_id = ?
      `,
      [
        content,
        conversationId,
        userId
      ]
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

    // Socket.IO se ejecuta después del commit.
    const io = getIO();

    io.to(`conversation_${conversationId}`).emit(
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
  // Verificar que la conversación pertenezca al usuario.
  const [conversations]: any = await pool.query(
    `
    SELECT id
    FROM conversations
    WHERE id = ?
      AND users_id = ?
    LIMIT 1
    `,
    [conversationId, userId]
  );

  if (!conversations.length) {
    throw new Error('CONVERSATION_NOT_FOUND');
  }

  // Recuperar los mensajes.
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

  // Recuperar los adjuntos asociados a esos mensajes.
  const messageIds = rows.map(
    (message: any) => message.id
  );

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

  // Agrupar adjuntos por mensaje.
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

  // Devolver cada mensaje con sus adjuntos.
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

  // Solo permite modificar mensajes
  // pertenecientes a conversaciones del usuario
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
    [
      messageId,
      userId
    ]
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

  const conversationId = messages[0].conversation_id;

  const io = getIO();

  io.to(`conversation_${conversationId}`).emit(
    'message_delivered',
    {
      messageId
    }
  );
};


export const simulateIncoming = async (
  {
    content,
    customerId,
    conversationId
  }: IncomingMessageDTO,
  userId: number
) => {

  let conversation: any = null;

  // Si se recibió un ID, buscar exclusivamente esa conversación.
  if (conversationId) {
    const [rows]: any = await pool.query(
      `
      SELECT
        c.id,
        c.users_id,
        c.customer_id,
        cu.user_id,
        cu.name
      FROM conversations c
      INNER JOIN customers cu
        ON cu.id = c.customer_id
      WHERE c.id = ?
        AND c.users_id = ?
        AND c.customer_id = ?
        AND cu.user_id = ?
      LIMIT 1
      `,
      [
        conversationId,
        userId,
        customerId,
        userId
      ]
    );

    if (!rows.length) {
      throw new Error('CONVERSATION_NOT_FOUND');
    }

    conversation = rows[0];

  } else {

    // Buscar si el cliente ya tiene una conversación.
    const [rows]: any = await pool.query(
      `
      SELECT
        c.id,
        c.users_id,
        c.customer_id,
        cu.user_id,
        cu.name
      FROM conversations c
      INNER JOIN customers cu
        ON cu.id = c.customer_id
      WHERE c.users_id = ?
        AND c.customer_id = ?
        AND cu.user_id = ?
      LIMIT 1
      `,
      [
        userId,
        customerId,
        userId
      ]
    );

    if (rows.length) {
      conversation = rows[0];
    } else {

      // No existe conversación: iniciar transacción.
      const connection = await pool.getConnection();

      try {
        await connection.beginTransaction();

        // Bloquear al usuario y consultar el límite.
        const usage = await checkConversationLimit(
          connection,
          userId
        );

        // Verificar que el cliente pertenezca al usuario.
        const [customerRows]: any = await connection.query(
          `
          SELECT id, name
          FROM customers
          WHERE id = ?
            AND user_id = ?
          LIMIT 1
          `,
          [
            customerId,
            userId
          ]
        );

        if (!customerRows.length) {
          throw new Error('CUSTOMER_NOT_FOUND');
        }

        // Repetir la búsqueda dentro de la transacción.
        // Otra solicitud podría haber creado la conversación
        // después de nuestra primera consulta.
        const [existingRows]: any = await connection.query(
          `
          SELECT id, users_id, customer_id
          FROM conversations
          WHERE users_id = ?
            AND customer_id = ?
          LIMIT 1
          `,
          [
            userId,
            customerId
          ]
        );

        if (existingRows.length) {
          conversation = {
            ...existingRows[0],
            name: customerRows[0].name
          };

        } else {

          if (usage.reached) {
            throw new Error('CONVERSATION_LIMIT_REACHED');
          }

          const [insertResult]: any = await connection.query(
            `
            INSERT INTO conversations
            (
              customer_id,
              users_id,
              last_message,
              last_message_at
            )
            VALUES (?, ?, ?, NOW())
            `,
            [
              customerId,
              userId,
              content
            ]
          );

          conversation = {
            id: insertResult.insertId,
            users_id: userId,
            customer_id: customerId,
            user_id: userId,
            name: customerRows[0].name
          };
        }

        await connection.commit();

      } catch (error) {
        await connection.rollback();
        throw error;

      } finally {
        connection.release();
      }
    }
  }

  // La conversación existe o acaba de crearse.
  // Los mensajes de conversaciones existentes no consumen cupo.
  const [result]: any = await pool.query(
    `
    INSERT INTO messages
    (
      content,
      direction,
      status,
      customer_id,
      conversation_id
    )
    VALUES (?, 'incoming', 'delivered', ?, ?)
    `,
    [
      content,
      customerId,
      conversation.id
    ]
  );

  const message = {
    id: result.insertId,
    content,
    customerId,
    conversationId: conversation.id,
    direction: 'incoming',
    status: 'delivered',
    created_at: new Date(),
    delivered_at: new Date()
  };

  // Actualizar última actividad.
  await pool.query(
    `
    UPDATE conversations
    SET
      last_message = ?,
      last_message_at = NOW()
    WHERE id = ?
      AND users_id = ?
    `,
    [
      content,
      conversation.id,
      userId
    ]
  );

  // Socket.IO.
  const io = getIO();

  io.to(`conversation_${conversation.id}`).emit(
    'new_message',
    message
  );

  // Notificación.
  const notificationService = new NotificationService();

  await notificationService.create(
    userId,
    'Nuevo mensaje',
    `${conversation.name} te envio un mensaje.`,
    'message',
    customerId
  );

  return message;
};
*/ 
