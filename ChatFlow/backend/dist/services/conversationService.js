"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createConversation = exports.getConversationById = exports.getConversations = void 0;
const database_1 = __importDefault(require("../config/database"));
const conversationLimitService_1 = require("./conversationLimitService");
const getConversations = async (userId) => {
    const [rows] = await database_1.default.query(`
    SELECT
      c.id,
      c.customer_id,
      c.users_id,
      c.last_message,
      c.last_message_at,

      cu.id AS customerIdData,
      cu.name,
      cu.phone,
      cu.status,
      cu.avatar

    FROM conversations c

    INNER JOIN customers cu
      ON c.customer_id = cu.id

    WHERE c.users_id = ?

    ORDER BY
      c.last_message_at DESC,
      c.id DESC
    `, [userId]);
    return rows.map((row) => ({
        id: row.id,
        customerId: row.customer_id,
        userId: row.users_id,
        last_message: row.last_message,
        last_message_at: row.last_message_at,
        customer: {
            id: row.customerIdData,
            name: row.name,
            phone: row.phone,
            status: row.status,
            avatar: row.avatar
        }
    }));
};
exports.getConversations = getConversations;
/**
 * Obtiene una conversación únicamente
 * si pertenece al usuario autenticado.
 */
const getConversationById = async (conversationId, userId) => {
    const [rows] = await database_1.default.query(`
    SELECT
      c.id,
      c.customer_id,
      c.users_id,
      c.last_message,
      c.last_message_at,

      cu.id AS customerIdData,
      cu.name,
      cu.phone,
      cu.status,
      cu.avatar

    FROM conversations c

    INNER JOIN customers cu
      ON c.customer_id = cu.id

    WHERE
      c.id = ?
      AND c.users_id = ?

    LIMIT 1
    `, [
        conversationId,
        userId
    ]);
    if (!rows.length) {
        return null;
    }
    const row = rows[0];
    return {
        id: row.id,
        customerId: row.customer_id,
        userId: row.users_id,
        last_message: row.last_message,
        last_message_at: row.last_message_at,
        customer: {
            id: row.customerIdData,
            name: row.name,
            phone: row.phone,
            status: row.status,
            avatar: row.avatar
        }
    };
};
exports.getConversationById = getConversationById;
const createConversation = async ({ customerId, userId }) => {
    const connection = await database_1.default.getConnection();
    try {
        await connection.beginTransaction();
        // Bloquear la fila del usuario y consultar su cupo.
        const usage = await (0, conversationLimitService_1.checkConversationLimit)(connection, userId);
        // Verificar que el cliente pertenezca al usuario.
        const [customerRows] = await connection.query(`
      SELECT id
      FROM customers
      WHERE id = ?
        AND user_id = ?
      LIMIT 1
      `, [customerId, userId]);
        if (!customerRows.length) {
            throw new Error('CUSTOMER_NOT_FOUND');
        }
        // Comprobar si ya existe una conversación.
        const [existingRows] = await connection.query(`
      SELECT
        c.id,
        c.customer_id,
        c.users_id,
        c.last_message,
        c.last_message_at,
        cu.id AS customerIdData,
        cu.name,
        cu.phone,
        cu.status,
        cu.avatar
      FROM conversations c
      INNER JOIN customers cu
        ON c.customer_id = cu.id
      WHERE c.customer_id = ?
        AND c.users_id = ?
      LIMIT 1
      `, [customerId, userId]);
        // Si ya existe, devolverla sin consumir otro cupo.
        if (existingRows.length > 0) {
            await connection.commit();
            const row = existingRows[0];
            return {
                id: row.id,
                customerId: row.customer_id,
                userId: row.users_id,
                last_message: row.last_message,
                last_message_at: row.last_message_at,
                customer: {
                    id: row.customerIdData,
                    name: row.name,
                    phone: row.phone,
                    status: row.status,
                    avatar: row.avatar
                }
            };
        }
        // Solo bloquear cuando realmente se necesita crear otra.
        if (usage.reached) {
            throw new Error('CONVERSATION_LIMIT_REACHED');
        }
        // Crear conversación.
        const [result] = await connection.query(`
      INSERT INTO conversations
      (
        customer_id,
        users_id
      )
      VALUES (?, ?)
      `, [customerId, userId]);
        // Recuperar la conversación creada.
        const [newRows] = await connection.query(`
      SELECT
        c.id,
        c.customer_id,
        c.users_id,
        c.last_message,
        c.last_message_at,
        cu.id AS customerIdData,
        cu.name,
        cu.phone,
        cu.status,
        cu.avatar
      FROM conversations c
      INNER JOIN customers cu
        ON c.customer_id = cu.id
      WHERE c.id = ?
        AND c.users_id = ?
      LIMIT 1
      `, [result.insertId, userId]);
        if (!newRows.length) {
            throw new Error('CONVERSATION_CREATE_FAILED');
        }
        await connection.commit();
        const row = newRows[0];
        return {
            id: row.id,
            customerId: row.customer_id,
            userId: row.users_id,
            last_message: row.last_message,
            last_message_at: row.last_message_at,
            customer: {
                id: row.customerIdData,
                name: row.name,
                phone: row.phone,
                status: row.status,
                avatar: row.avatar
            }
        };
    }
    catch (error) {
        await connection.rollback();
        throw error;
    }
    finally {
        connection.release();
    }
};
exports.createConversation = createConversation;
/*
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
      SELECT id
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
      throw new Error(
        'CUSTOMER_NOT_FOUND'
      );
    }

    const [existingRows]: any = await connection.query(
      `
      SELECT
        c.id,
        c.customer_id,
        c.users_id,
        c.last_message,
        c.last_message_at,

        cu.id AS customerIdData,
        cu.name,
        cu.phone,
        cu.status,
        cu.avatar

      FROM conversations c

      INNER JOIN customers cu
        ON c.customer_id = cu.id

      WHERE c.customer_id = ?
        AND c.users_id = ?

      LIMIT 1
      `,
      [
        customerId,
        userId
      ]
    );

    if (existingRows.length > 0) {
      await connection.commit();

      const row = existingRows[0];

      return {
        id: row.id,
        customerId: row.customer_id,
        userId: row.users_id,

        last_message: row.last_message,
        last_message_at: row.last_message_at,

        customer: {
          id: row.customerIdData,
          name: row.name,
          phone: row.phone,
          status: row.status,
          avatar: row.avatar
        }
      };
    }

    const [result]: any = await connection.query(
      `
      INSERT INTO conversations
      (
        customer_id,
        users_id
      )
      VALUES (?, ?)
      `,
      [
        customerId,
        userId
      ]
    );

    const [newRows]: any = await connection.query(
      `
      SELECT
        c.id,
        c.customer_id,
        c.users_id,
        c.last_message,
        c.last_message_at,

        cu.id AS customerIdData,
        cu.name,
        cu.phone,
        cu.status,
        cu.avatar

      FROM conversations c

      INNER JOIN customers cu
        ON c.customer_id = cu.id

      WHERE c.id = ?
        AND c.users_id = ?

      LIMIT 1
      `,
      [
        result.insertId,
        userId
      ]
    );

    if (!newRows.length) {
      throw new Error(
        'CONVERSATION_CREATE_FAILED'
      );
    }

    await connection.commit();

    const row = newRows[0];

    return {
      id: row.id,
      customerId: row.customer_id,
      userId: row.users_id,

      last_message: row.last_message,
      last_message_at: row.last_message_at,

      customer: {
        id: row.customerIdData,
        name: row.name,
        phone: row.phone,
        status: row.status,
        avatar: row.avatar
      }
    };

  } catch (error) {
    await connection.rollback();
    throw error;

  } finally {
    connection.release();
  }
};
*/ 
