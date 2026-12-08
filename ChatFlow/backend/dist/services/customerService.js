"use strict";
/*import pool from '../config/database';
import { Customer, CreateCustomer } from '../models/Customer';

export class CustomerService {

  async getCustomers(
    userId: number,
    search?: string,
    status?: string
  ): Promise<Customer[]> {

    let query = `
      SELECT
        id,
        user_id,
        name,
        phone,
        email,
        status,
        last_message_at,
        created_at,
        updated_at,
        avatar
      FROM customers
      WHERE user_id = ?
    `;

    const params: any[] = [userId];

    if (status && status !== 'all') {
      query += ` AND status = ? `;
      params.push(status);
    }

    if (search) {
      query += `
        AND (
          name LIKE ?
          OR phone LIKE ?
        )
      `;

      params.push(`%${search}%`);
      params.push(`%${search}%`);
    }

    query += ` ORDER BY name ASC `;

    const [rows]: any = await pool.query(
      query,
      params
    );

    return rows;
  }


  async findAllByUser(userId: number): Promise<Customer[]> {

    const [rows]: any = await pool.execute(
      `
      SELECT
        id,
        user_id,
        name,
        phone,
        email,
        status,
        last_message_at,
        created_at,
        updated_at,
        avatar
      FROM customers
      WHERE user_id = ?
      ORDER BY created_at DESC
      `,
      [userId]
    );

    return rows;
  }


  async create(
    userId: number,
    data: CreateCustomer
  ): Promise<Customer> {

    const connection = await pool.getConnection();

    try {

      await connection.beginTransaction();

      const [userRows]: any = await connection.execute(
        `
        SELECT customers_limit
        FROM users
        WHERE id = ?
        FOR UPDATE
        `,
        [userId]
      );

      if (!userRows.length) {
        throw new Error('USER_NOT_FOUND');
      }

      const customersLimit = Number(
        userRows[0].customers_limit
      );

      if (
        !Number.isFinite(customersLimit) ||
        customersLimit < 0
      ) {
        throw new Error('INVALID_CUSTOMER_LIMIT');
      }


      const [countRows]: any = await connection.execute(
        `
        SELECT COUNT(*) AS total
        FROM customers
        WHERE user_id = ?
        `,
        [userId]
      );

      const currentCustomers = Number(
        countRows[0].total
      );


      if (currentCustomers >= customersLimit) {
        throw new Error('CUSTOMER_LIMIT_REACHED');
      }

      const [result]: any = await connection.execute(
        `
        INSERT INTO customers
          (
            user_id,
            name,
            phone,
            email,
            status
          )
        VALUES (?, ?, ?, ?, ?)
        `,
        [
          userId,
          data.name,
          data.phone,
          data.email || null,
          data.status || 'new'
        ]
      );


      const [rows]: any = await connection.execute(
        `
        SELECT
          id,
          user_id,
          name,
          phone,
          email,
          status,
          last_message_at,
          created_at,
          updated_at,
          avatar
        FROM customers
        WHERE id = ?
          AND user_id = ?
        LIMIT 1
        `,
        [
          result.insertId,
          userId
        ]
      );


      if (!rows.length) {
        throw new Error('CUSTOMER_CREATE_FAILED');
      }


      await connection.commit();

      return {
        ...rows[0],
        tags: []
      };

    } catch (error) {

      await connection.rollback();

      throw error;

    } finally {

      connection.release();

    }
  }


  async findById(
    userId: number,
    id: number
  ): Promise<Customer | null> {

    const [rows]: any = await pool.execute(
      `
      SELECT
        id,
        user_id,
        name,
        phone,
        email,
        status,
        last_message_at,
        created_at,
        updated_at,
        avatar
      FROM customers
      WHERE id = ?
        AND user_id = ?
      LIMIT 1
      `,
      [
        id,
        userId
      ]
    );

    if (!rows.length) {
      return null;
    }

    return rows[0];
  }


  async update(
    userId: number,
    id: number,
    data: Partial<Customer>
  ): Promise<Customer | null> {

    if (data.status === undefined) {
      return null;
    }

    const validStatuses = [
      'new',
      'in_conversation',
      'closed',
      'lost',
      'won'
    ] as const;

    if (
      typeof data.status !== 'string' ||
      !validStatuses.includes(
        data.status as typeof validStatuses[number]
      )
    ) {
      throw new Error('INVALID_STATUS');
    }


    const [result]: any = await pool.execute(
      `
      UPDATE customers
      SET
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND user_id = ?
      `,
      [
        data.status,
        id,
        userId
      ]
    );


    if (result.affectedRows === 0) {
      return null;
    }


    return this.findById(
      userId,
      id
    );
  }


  async delete(
    userId: number,
    id: number
  ): Promise<boolean> {

    const [result]: any = await pool.execute(
      `
      DELETE FROM customers
      WHERE id = ?
        AND user_id = ?
      `,
      [
        id,
        userId
      ]
    );

    return result.affectedRows > 0;
  }
}
*/
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerService = void 0;
const database_1 = __importDefault(require("../config/database"));
class CustomerService {
    async getCustomers(userId, search, status) {
        let query = `
      SELECT
        c.id,
        cu.user_id AS user_id,
        c.name,
        c.phone,
        c.email,
        cu.status,
        c.last_message_at,
        c.created_at,
        c.updated_at,
        c.avatar
      FROM customers c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.id
      WHERE cu.user_id = ?
    `;
        const params = [userId];
        if (status && status !== 'all') {
            query += ` AND cu.status = ? `;
            params.push(status);
        }
        if (search) {
            query += `
        AND (
          c.name LIKE ?
          OR c.phone LIKE ?
        )
      `;
            params.push(`%${search}%`, `%${search}%`);
        }
        query += ` ORDER BY c.name ASC `;
        const [rows] = await database_1.default.query(query, params);
        return rows;
    }
    async findAllByUser(userId) {
        const [rows] = await database_1.default.execute(`
      SELECT
        c.id,
        cu.user_id AS user_id,
        c.name,
        c.phone,
        c.email,
        cu.status,
        c.last_message_at,
        c.created_at,
        c.updated_at,
        c.avatar
      FROM customers c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.id
      WHERE cu.user_id = ?
      ORDER BY c.created_at DESC
      `, [userId]);
        return rows;
    }
    async create(userId, data) {
        const connection = await database_1.default.getConnection();
        try {
            await connection.beginTransaction();
            /*
             * Bloqueamos al usuario para evitar que dos
             * solicitudes simultáneas superen su límite.
             */
            const [userRows] = await connection.execute(`
        SELECT customers_limit
        FROM users
        WHERE id = ?
        FOR UPDATE
        `, [userId]);
            if (!userRows.length) {
                throw new Error('USER_NOT_FOUND');
            }
            const customersLimit = Number(userRows[0].customers_limit);
            if (!Number.isFinite(customersLimit) ||
                customersLimit < 0) {
                throw new Error('INVALID_CUSTOMER_LIMIT');
            }
            /*
             * Buscamos si el teléfono ya existe globalmente.
             * Si existe, reutilizamos ese contacto.
             */
            const [existingCustomers] = await connection.execute(`
        SELECT id
        FROM customers
        WHERE phone = ?
        ORDER BY id ASC
        LIMIT 1
        FOR UPDATE
        `, [data.phone]);
            let customerId;
            if (existingCustomers.length > 0) {
                customerId = Number(existingCustomers[0].id);
            }
            else {
                /*
                 * Solo contamos los contactos asociados
                 * a esta empresa.
                 */
                const [countRows] = await connection.execute(`
          SELECT COUNT(*) AS total
          FROM customer_users
          WHERE user_id = ?
          `, [userId]);
                const currentCustomers = Number(countRows[0].total);
                if (currentCustomers >= customersLimit) {
                    throw new Error('CUSTOMER_LIMIT_REACHED');
                }
                /*
                 * El contacto todavía no existe.
                 * Creamos su registro global.
                 */
                const [result] = await connection.execute(`
          INSERT INTO customers
          (
            name,
            phone,
            email
          )
          VALUES (?, ?, ?)
          `, [
                    data.name,
                    data.phone,
                    data.email || null
                ]);
                customerId = Number(result.insertId);
            }
            /*
             * Comprobamos si el contacto ya está asociado
             * a esta empresa.
             */
            const [associationRows] = await connection.execute(`
        SELECT customer_id
        FROM customer_users
        WHERE customer_id = ?
          AND user_id = ?
        LIMIT 1
        `, [customerId, userId]);
            if (!associationRows.length) {
                /*
                 * Si es una asociación nueva, verificamos
                 * nuevamente el límite de la empresa.
                 */
                const [countRows] = await connection.execute(`
          SELECT COUNT(*) AS total
          FROM customer_users
          WHERE user_id = ?
          `, [userId]);
                const currentCustomers = Number(countRows[0].total);
                if (currentCustomers >= customersLimit) {
                    throw new Error('CUSTOMER_LIMIT_REACHED');
                }
                await connection.execute(`
          INSERT INTO customer_users
          (
            customer_id,
            user_id,
            status
          )
          VALUES (?, ?, ?)
          `, [
                    customerId,
                    userId,
                    data.status || 'new'
                ]);
            }
            /*
             * Recuperamos el contacto junto con el estado
             * correspondiente a esta empresa.
             */
            const [rows] = await connection.execute(`
        SELECT
          c.id,
          cu.user_id AS user_id,
          c.name,
          c.phone,
          c.email,
          cu.status,
          c.last_message_at,
          c.created_at,
          c.updated_at,
          c.avatar
        FROM customers c
        INNER JOIN customer_users cu
          ON cu.customer_id = c.id
        WHERE c.id = ?
          AND cu.user_id = ?
        LIMIT 1
        `, [customerId, userId]);
            if (!rows.length) {
                throw new Error('CUSTOMER_CREATE_FAILED');
            }
            await connection.commit();
            return {
                ...rows[0],
                tags: []
            };
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    }
    async findById(userId, id) {
        const [rows] = await database_1.default.execute(`
      SELECT
        c.id,
        cu.user_id AS user_id,
        c.name,
        c.phone,
        c.email,
        cu.status,
        c.last_message_at,
        c.created_at,
        c.updated_at,
        c.avatar
      FROM customers c
      INNER JOIN customer_users cu
        ON cu.customer_id = c.id
      WHERE c.id = ?
        AND cu.user_id = ?
      LIMIT 1
      `, [id, userId]);
        if (!rows.length) {
            return null;
        }
        return rows[0];
    }
    async update(userId, id, data) {
        /*
         * El estado ahora pertenece a la relación
         * entre el contacto y la empresa.
         */
        if (data.status === undefined) {
            return null;
        }
        const validStatuses = [
            'new',
            'in_conversation',
            'closed',
            'lost',
            'won'
        ];
        if (typeof data.status !== 'string' ||
            !validStatuses.includes(data.status)) {
            throw new Error('INVALID_STATUS');
        }
        const [result] = await database_1.default.execute(`
      UPDATE customer_users
      SET
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE customer_id = ?
        AND user_id = ?
      `, [
            data.status,
            id,
            userId
        ]);
        if (result.affectedRows === 0) {
            return null;
        }
        return this.findById(userId, id);
    }
    async delete(userId, id) {
        const connection = await database_1.default.getConnection();
        try {
            await connection.beginTransaction();
            /*
             * Comprobamos que el contacto esté asociado
             * a esta empresa.
             */
            const [associationRows] = await connection.execute(`
        SELECT customer_id
        FROM customer_users
        WHERE customer_id = ?
          AND user_id = ?
        LIMIT 1
        `, [id, userId]);
            if (!associationRows.length) {
                await connection.rollback();
                return false;
            }
            /*
             * Eliminamos las conversaciones de esta empresa
             * con este contacto.
             */
            await connection.execute(`
        DELETE FROM conversations
        WHERE customer_id = ?
          AND users_id = ?
        `, [id, userId]);
            /*
             * Eliminamos únicamente la asociación.
             */
            await connection.execute(`
        DELETE FROM customer_users
        WHERE customer_id = ?
          AND user_id = ?
        `, [id, userId]);
            /*
             * Si ninguna empresa utiliza el contacto,
             * podemos eliminar su registro global.
             */
            const [remainingRows] = await connection.execute(`
        SELECT customer_id
        FROM customer_users
        WHERE customer_id = ?
        LIMIT 1
        `, [id]);
            if (!remainingRows.length) {
                await connection.execute(`
          DELETE FROM customers
          WHERE id = ?
          `, [id]);
            }
            await connection.commit();
            return true;
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    }
}
exports.CustomerService = CustomerService;
