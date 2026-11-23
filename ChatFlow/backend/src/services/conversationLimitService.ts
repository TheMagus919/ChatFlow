
import { PoolConnection } from 'mysql2/promise';

export type SubscriptionPlan = 'free' | 'pro' | 'business';

export const CONVERSATION_LIMITS: Record<SubscriptionPlan, number> = {
  free: 10,
  pro: 100,
  business: 1000
};

export interface ConversationUsage {
  plan: SubscriptionPlan;
  limit: number;
  used: number;
  remaining: number;
  reached: boolean;
}

/**
 * Debe ejecutarse dentro de una transacción.
 *
 * Bloquea la fila del usuario hasta que termine la transacción.
 * Esto evita que dos solicitudes simultáneas superen el cupo.
 */
export const checkConversationLimit = async (
  connection: PoolConnection,
  userId: number
): Promise<ConversationUsage> => {

  const [userRows]: any = await connection.query(
    `
    SELECT id, subscription
    FROM users
    WHERE id = ?
    LIMIT 1
    FOR UPDATE
    `,
    [userId]
  );

  if (!userRows.length) {
    throw new Error('USER_NOT_FOUND');
  }

  const plan = (
    userRows[0].subscription || 'free'
  ) as SubscriptionPlan;

  const limit =
    CONVERSATION_LIMITS[plan] ??
    CONVERSATION_LIMITS.free;

  const [countRows]: any = await connection.query(
    `
    SELECT COUNT(*) AS total
    FROM conversations
    WHERE users_id = ?
    `,
    [userId]
  );

  const used = Number(countRows[0].total);

  return {
    plan,
    limit,
    used,
    remaining: Math.max(0, limit - used),
    reached: used >= limit
  };
};

/**
 * Obtiene el uso actual sin bloquear al usuario.
 * Se utiliza para mostrar el estado del plan en el frontend.
 */
export const getConversationUsage = async (
  userId: number
): Promise<ConversationUsage> => {

  const { default: pool } = await import('../config/database');

  const [rows]: any = await pool.query(
    `
    SELECT
      u.subscription,
      COUNT(c.id) AS total
    FROM users u
    LEFT JOIN conversations c
      ON c.users_id = u.id
    WHERE u.id = ?
    GROUP BY u.id, u.subscription
    `,
    [userId]
  );

  if (!rows.length) {
    throw new Error('USER_NOT_FOUND');
  }

  const plan = (
    rows[0].subscription || 'free'
  ) as SubscriptionPlan;

  const limit =
    CONVERSATION_LIMITS[plan] ??
    CONVERSATION_LIMITS.free;

  const used = Number(rows[0].total);

  return {
    plan,
    limit,
    used,
    remaining: Math.max(0, limit - used),
    reached: used >= limit
  };
};
