"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authController_1 = require("../controllers/authController");
const auth_1 = require("../middleware/auth");
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const router = (0, express_1.Router)();
const controller = new authController_1.AuthController();
const loginLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'LOGIN_RATE_LIMIT',
        message: 'Demasiados intentos de inicio de sesión. Esperá unos minutos.'
    }
});
// Auth
router.post('/register', (req, res) => controller.register(req, res));
router.post('/login', loginLimiter, (req, res) => controller.login(req, res));
router.post('/logout', auth_1.authenticateToken, (req, res) => controller.logout(req, res));
// Usuario autenticado
router.get('/me', auth_1.authenticateToken, (req, res) => controller.me(req, res));
// Actualizar perfil
router.put('/me', auth_1.authenticateToken, (req, res) => controller.updateProfile(req, res));
// Cambiar contraseña
router.put('/me/password', auth_1.authenticateToken, (req, res) => controller.changePassword(req, res));
exports.default = router;
