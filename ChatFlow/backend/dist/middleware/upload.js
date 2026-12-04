"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadMessageFiles = void 0;
const crypto_1 = require("crypto");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const uploadDirectory = path_1.default.join(process.cwd(), 'uploads', 'messages');
if (!fs_1.default.existsSync(uploadDirectory)) {
    fs_1.default.mkdirSync(uploadDirectory, { recursive: true });
}
const allowedTypes = {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/webp': ['.webp'],
    'application/pdf': ['.pdf'],
    'application/msword': ['.doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    'application/vnd.ms-excel': ['.xls'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    'text/plain': ['.txt']
};
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, callback) => {
        callback(null, uploadDirectory);
    },
    filename: (_req, file, callback) => {
        const extension = path_1.default.extname(file.originalname).toLowerCase();
        const uniqueName = `${Date.now()}-${(0, crypto_1.randomUUID)()}${extension}`;
        callback(null, uniqueName);
    }
});
const fileFilter = (_req, file, callback) => {
    const extension = path_1.default.extname(file.originalname).toLowerCase();
    const validExtensions = allowedTypes[file.mimetype];
    if (!validExtensions || !validExtensions.includes(extension)) {
        return callback(new Error('FILE_TYPE_NOT_ALLOWED'));
    }
    callback(null, true);
};
const upload = (0, multer_1.default)({
    storage,
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 5
    }
});
const uploadMessageFiles = (req, res, next) => {
    upload.array('files', 5)(req, res, (error) => {
        if (!error) {
            return next();
        }
        if (error instanceof multer_1.default.MulterError) {
            if (error.code === 'LIMIT_FILE_SIZE') {
                res.status(400).json({
                    error: 'Cada archivo puede pesar como máximo 10 MB.'
                });
                return;
            }
            if (error.code === 'LIMIT_FILE_COUNT') {
                res.status(400).json({
                    error: 'Podés adjuntar hasta 5 archivos por mensaje.'
                });
                return;
            }
            res.status(400).json({
                error: 'No se pudieron procesar los archivos.'
            });
            return;
        }
        if (error.message === 'FILE_TYPE_NOT_ALLOWED') {
            res.status(400).json({
                error: 'El tipo de archivo no está permitido.'
            });
            return;
        }
        next(error);
    });
};
exports.uploadMessageFiles = uploadMessageFiles;
