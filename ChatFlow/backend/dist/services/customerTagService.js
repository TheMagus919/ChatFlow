"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerTagService = void 0;
const database_1 = __importDefault(require("../config/database"));
class CustomerTagService {
    async assignTagsToCustomer(customerId, userId, tagIds) {
        const customerIdNumber = Number(customerId);
        const userIdNumber = Number(userId);
        if (!Number.isInteger(customerIdNumber) || customerIdNumber <= 0 ||
            !Number.isInteger(userIdNumber) || userIdNumber <= 0) {
            throw new Error('Invalid customer or user ID');
        }
        if (!Array.isArray(tagIds)) {
            throw new Error('Invalid tag IDs');
        }
        const normalizedTagIds = [
            ...new Set(tagIds.map(id => String(id).trim()))
        ];
        if (normalizedTagIds.some(id => !id || id.length > 50)) {
            throw new Error('One or more tags are invalid');
        }
        const connection = await database_1.default.getConnection();
        try {
            await connection.beginTransaction();
            const [customerRows] = await connection.execute(`
        SELECT customer_id
        FROM customer_users
        WHERE customer_id = ? AND user_id = ?
        LIMIT 1
        `, [customerIdNumber, userIdNumber]);
            if (!customerRows.length) {
                throw new Error('Customer not found');
            }
            if (normalizedTagIds.length > 0) {
                const placeholders = normalizedTagIds.map(() => '?').join(', ');
                const [tagRows] = await connection.execute(`
          SELECT t.id
          FROM tags t
          WHERE t.id IN (${placeholders})
            AND (
              t.user_id IS NULL
              OR (
                t.user_id = ?
                AND EXISTS (
                  SELECT 1
                  FROM users u
                  WHERE u.id = ?
                    AND LOWER(u.subscription) IN ('pro', 'business')
                )
              )
            )
          `, [
                    ...normalizedTagIds,
                    userIdNumber,
                    userIdNumber
                ]);
                const validIds = new Set(tagRows.map((tag) => String(tag.id)));
                if (normalizedTagIds.some(id => !validIds.has(id))) {
                    throw new Error('TAG_PLAN_RESTRICTED');
                }
            }
            // Solo reemplaza las etiquetas de este usuario y este cliente.
            await connection.execute(`
        DELETE FROM customer_tags
        WHERE customer_id = ? AND user_id = ?
        `, [customerIdNumber, userIdNumber]);
            if (normalizedTagIds.length > 0) {
                const values = normalizedTagIds.map(() => '(?, ?, ?)').join(', ');
                const params = normalizedTagIds.flatMap(tagId => [
                    customerIdNumber,
                    userIdNumber,
                    tagId
                ]);
                await connection.execute(`
          INSERT INTO customer_tags (customer_id, user_id, tag_id)
          VALUES ${values}
          `, params);
            }
            const [updatedRows] = await connection.execute(`
        SELECT
          c.*,
          cu.user_id,
          cu.status,
          GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',') AS tag_names,
          GROUP_CONCAT(t.color ORDER BY t.name SEPARATOR ',') AS tag_colors
        FROM customers c
        INNER JOIN customer_users cu
          ON cu.customer_id = c.id
        LEFT JOIN customer_tags ct
          ON ct.customer_id = c.id
          AND ct.user_id = cu.user_id
        LEFT JOIN tags t
          ON t.id = ct.tag_id
        WHERE c.id = ?
          AND cu.user_id = ?
        GROUP BY c.id, cu.user_id, cu.status
        `, [customerIdNumber, userIdNumber]);
            await connection.commit();
            return updatedRows[0] ?? null;
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    }
    async findTagsByCustomer(customerId, userId) {
        const customerIdNumber = Number(customerId);
        const userIdNumber = Number(userId);
        if (!Number.isInteger(customerIdNumber) || customerIdNumber <= 0 ||
            !Number.isInteger(userIdNumber) || userIdNumber <= 0) {
            throw new Error('Invalid customer or user ID');
        }
        const [rows] = await database_1.default.execute(`
      SELECT
        t.id,
        t.name,
        t.color,
        t.description,
        t.user_id
      FROM customer_tags ct
      INNER JOIN customer_users cu
        ON cu.customer_id = ct.customer_id
        AND cu.user_id = ct.user_id
      INNER JOIN tags t
        ON t.id = ct.tag_id
      WHERE ct.customer_id = ?
        AND ct.user_id = ?
        AND (
          t.user_id IS NULL
          OR (
            t.user_id = ?
            AND EXISTS (
              SELECT 1
              FROM users u
              WHERE u.id = ?
                AND LOWER(u.subscription) IN ('pro', 'business')
            )
          )
        )
      ORDER BY t.name ASC
      `, [
            customerIdNumber,
            userIdNumber,
            userIdNumber,
            userIdNumber
        ]);
        return Array.isArray(rows) ? rows : [];
    }
}
exports.CustomerTagService = CustomerTagService;
/*
import pool from '../config/database';

export class CustomerTagService {

  async assignTagsToCustomer(
    customerId: string,
    userId: string,
    tagIds: string[]
  ): Promise<any> {
    const customerIdNumber = Number(customerId);
    const userIdNumber = Number(userId);

    if (
      !Number.isInteger(customerIdNumber) ||
      customerIdNumber <= 0 ||
      !Number.isInteger(userIdNumber) ||
      userIdNumber <= 0
    ) {
      throw new Error('Invalid customer or user ID');
    }

    if (!Array.isArray(tagIds)) {
      throw new Error('Invalid tag IDs');
    }

    const normalizedTagIds = [
      ...new Set(tagIds.map(id => String(id).trim()))
    ];

    if (
      normalizedTagIds.some(
        id => !id || id.length > 50
      )
    ) {
      throw new Error('One or more tags are invalid');
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Verificar que el cliente pertenezca al usuario
      const [customerRows]: any = await connection.execute(
        `
        SELECT id
        FROM customers
        WHERE id = ?
          AND user_id = ?
        LIMIT 1
        `,
        [customerIdNumber, userIdNumber]
      );

      if (!customerRows.length) {
        throw new Error('Customer not found');
      }

      if (normalizedTagIds.length > 0) {

        const placeholders = normalizedTagIds
          .map(() => '?')
          .join(', ');

        // Verificar que las etiquetas estén permitidas
        const [tagRows]: any = await connection.execute(
          `
          SELECT t.id
          FROM tags t
          WHERE t.id IN (${placeholders})
            AND (
              t.user_id IS NULL
              OR (
                t.user_id = ?
                AND EXISTS (
                  SELECT 1
                  FROM users u
                  WHERE u.id = ?
                    AND LOWER(u.subscription) IN ('pro', 'business')
                )
              )
            )
          `,
          [
            ...normalizedTagIds,
            userIdNumber,
            userIdNumber
          ]
        );

        const existingTagIds = new Set(
          tagRows.map((tag: any) => String(tag.id))
        );

        const invalidTagIds = normalizedTagIds.filter(
          tagId => !existingTagIds.has(tagId)
        );

        if (invalidTagIds.length > 0) {
          throw new Error('TAG_PLAN_RESTRICTED');
        }
      }

      // Reemplazar las etiquetas asignadas al cliente
      await connection.execute(
        `
        DELETE FROM customer_tags
        WHERE customer_id = ?
        `,
        [customerIdNumber]
      );

      if (normalizedTagIds.length > 0) {

        const values = normalizedTagIds
          .map(() => '(?, ?)')
          .join(', ');

        const params = normalizedTagIds.flatMap(tagId => [
          customerIdNumber,
          tagId
        ]);

        await connection.execute(
          `
          INSERT INTO customer_tags
            (customer_id, tag_id)
          VALUES ${values}
          `,
          params
        );
      }

      const [updatedCustomers]: any = await connection.execute(
        `
        SELECT
          c.*,
          GROUP_CONCAT(
            t.name
            ORDER BY t.name
            SEPARATOR ','
          ) AS tag_names,
          GROUP_CONCAT(
            t.color
            ORDER BY t.name
            SEPARATOR ','
          ) AS tag_colors
        FROM customers c
        LEFT JOIN customer_tags ct
          ON c.id = ct.customer_id
        LEFT JOIN tags t
          ON t.id = ct.tag_id
        WHERE c.id = ?
          AND c.user_id = ?
        GROUP BY c.id
        `,
        [customerIdNumber, userIdNumber]
      );

      await connection.commit();

      return updatedCustomers[0] ?? null;

    } catch (error) {

      await connection.rollback();
      throw error;

    } finally {

      connection.release();

    }
  }

  async findTagsByCustomer(
    customerId: string,
    userId: string
  ): Promise<any[]> {
    const customerIdNumber = Number(customerId);
    const userIdNumber = Number(userId);

    if (
      !Number.isInteger(customerIdNumber) ||
      customerIdNumber <= 0 ||
      !Number.isInteger(userIdNumber) ||
      userIdNumber <= 0
    ) {
      throw new Error('Invalid customer or user ID');
    }

    const [rows]: any = await pool.execute(
      `
      SELECT
        t.id,
        t.name,
        t.color,
        t.description,
        t.user_id
      FROM tags t
      INNER JOIN customer_tags ct
        ON t.id = ct.tag_id
      INNER JOIN customers c
        ON ct.customer_id = c.id
      WHERE c.id = ?
        AND c.user_id = ?
        AND (
          t.user_id IS NULL
          OR (
            t.user_id = ?
            AND EXISTS (
              SELECT 1
              FROM users u
              WHERE u.id = ?
                AND LOWER(u.subscription) IN ('pro', 'business')
            )
          )
        )
      ORDER BY t.name ASC
      `,
      [
        customerIdNumber,
        userIdNumber,
        userIdNumber,
        userIdNumber
      ]
    );

    return Array.isArray(rows) ? rows : [];
  }
}
*/ 
