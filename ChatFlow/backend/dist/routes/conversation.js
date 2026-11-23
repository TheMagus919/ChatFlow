"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const conversationController_1 = require("../controllers/conversationController");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
// Uso y límite del plan.
router.get('/usage', auth_1.authenticateToken, conversationController_1.getConversationUsageController);
// Listado de conversaciones.
router.get('/', auth_1.authenticateToken, conversationController_1.getConversations);
// Crear conversación.
router.post('/', auth_1.authenticateToken, conversationController_1.createConversation);
// Obtener una conversación específica.
router.get('/:id', auth_1.authenticateToken, conversationController_1.getConversationById);
exports.default = router;
