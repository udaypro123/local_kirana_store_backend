import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const setUserBlockedValidation = [
  body('blocked').isBoolean().withMessage('blocked must be a boolean'),
  validate
];
