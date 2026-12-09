import pool from '../config/database';
import { checkConversationLimit } from './conversationLimitService';

const conversationSelect = `
  SELECT
    c.id,
    c.customer_id,
    c.users_id,
    c.last_message,
    c.last_message_at,

    customer.id AS customerIdData,
    customer.name,
    customer.phone,
    customer.avatar,

    cu.status

  FROM conversations c

  INNER JOIN customers customer
    ON customer.id = c.customer_id

  INNER JOIN customer_users cu
    ON cu.customer_id = c.customer_id
    AND cu.user_id = c.users_id
`;

const mapConversation = (row: any) => ({
  id: row.id,
  customerId: row.customer_id,
  userId: row.users_id,
  user_id: row.users_id,
  status: row.status,
  last_message: row.last_message,
  last_message_at: row.last_message_at,

  customer: {
    id: row.customerIdData,
    name: row.name,
    phone: row.phone,
    status: row.status,
    avatar: row.avatar
  }
});

export const getConversations = async (userId: number) => {
  const [rows]: any = await pool.query(
    `
    ${conversationSelect}
    WHERE c.users_id = ?
    ORDER BY c.last_message_at DESC, c.id DESC
    `,
    [userId]
  );

  return rows.map(mapConversation);
};

export const getConversationById = async (
  conversationId: number,
  userId: number
) => {
  const [rows]: any = await pool.query(
    `
    ${conversationSelect}
    WHERE c.id = ?
      AND c.users_id = ?
    LIMIT 1
    `,
    [conversationId, userId]
  );

  return rows.length ? mapConversation(rows[0]) : null;
};

export const createConversation = async ({
  customerId,
  userId
}: {
  customerId: number;
  userId: number;
}) => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [customerRows]: any = await connection.query(
      `
      SELECT c.id
      FROM customers c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.id
      WHERE c.id = ?
        AND cu.user_id = ?
      LIMIT 1
      `,
      [customerId, userId]
    );

    if (!customerRows.length) {
      throw new Error('CUSTOMER_NOT_FOUND');
    }

    const [existingRows]: any = await connection.query(
      `
      ${conversationSelect}
      WHERE c.customer_id = ?
        AND c.users_id = ?
      LIMIT 1
      `,
      [customerId, userId]
    );

    if (existingRows.length) {
      await connection.commit();
      return mapConversation(existingRows[0]);
    }

    const usage = await checkConversationLimit(
      connection,
      userId
    );

    if (usage.reached) {
      throw new Error('CONVERSATION_LIMIT_REACHED');
    }

    const [result]: any = await connection.query(
      `
      INSERT INTO conversations (customer_id, users_id)
      VALUES (?, ?)
      `,
      [customerId, userId]
    );

    const [newRows]: any = await connection.query(
      `
      ${conversationSelect}
      WHERE c.id = ?
        AND c.users_id = ?
      LIMIT 1
      `,
      [result.insertId, userId]
    );

    if (!newRows.length) {
      throw new Error('CONVERSATION_CREATE_FAILED');
    }

    await connection.commit();

    return mapConversation(newRows[0]);

  } catch (error) {
    await connection.rollback();
    throw error;

  } finally {
    connection.release();
  }
};
