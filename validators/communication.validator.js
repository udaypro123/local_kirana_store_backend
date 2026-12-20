import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const sendMessageValidation = [
  body('message').isString().trim().isLength({ min: 1, max: 2000 }),
  validate
];
