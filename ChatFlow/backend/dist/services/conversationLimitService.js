"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConversationUsage = exports.checkConversationLimit = exports.CONVERSATION_LIMITS = void 0;
exports.CONVERSATION_LIMITS = {
    free: 10,
    pro: 100,
    business: 1000
};
/**
 * Debe ejecutarse dentro de una transacción.
 *
 * Bloquea la fila del usuario hasta que termine la transacción.
 * Esto evita que dos solicitudes simultáneas superen el cupo.
 */
const checkConversationLimit = async (connection, userId) => {
    const [userRows] = await connection.query(`
    SELECT id, subscription
    FROM users
    WHERE id = ?
    LIMIT 1
    FOR UPDATE
    `, [userId]);
    if (!userRows.length) {
        throw new Error('USER_NOT_FOUND');
    }
    const plan = (userRows[0].subscription || 'free');
    const limit = exports.CONVERSATION_LIMITS[plan] ??
        exports.CONVERSATION_LIMITS.free;
    const [countRows] = await connection.query(`
    SELECT COUNT(*) AS total
    FROM conversations
    WHERE users_id = ?
    `, [userId]);
    const used = Number(countRows[0].total);
    return {
        plan,
        limit,
        used,
        remaining: Math.max(0, limit - used),
        reached: used >= limit
    };
};
exports.checkConversationLimit = checkConversationLimit;
/**
 * Obtiene el uso actual sin bloquear al usuario.
 * Se utiliza para mostrar el estado del plan en el frontend.
 */
const getConversationUsage = async (userId) => {
    const { default: pool } = await Promise.resolve().then(() => __importStar(require('../config/database')));
    const [rows] = await pool.query(`
    SELECT
      u.subscription,
      COUNT(c.id) AS total
    FROM users u
    LEFT JOIN conversations c
      ON c.users_id = u.id
    WHERE u.id = ?
    GROUP BY u.id, u.subscription
    `, [userId]);
    if (!rows.length) {
        throw new Error('USER_NOT_FOUND');
    }
    const plan = (rows[0].subscription || 'free');
    const limit = exports.CONVERSATION_LIMITS[plan] ??
        exports.CONVERSATION_LIMITS.free;
    const used = Number(rows[0].total);
    return {
        plan,
        limit,
        used,
        remaining: Math.max(0, limit - used),
        reached: used >= limit
    };
};
exports.getConversationUsage = getConversationUsage;
