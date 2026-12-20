import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const placeOrderValidation = [
  body('items').isArray({ min: 1 }).withMessage('items must be a non-empty array'),
  validate
];

export const updateOrderStatusValidation = [
  body('status').isIn(['pending', 'confirmed', 'completed', 'cancelled']).withMessage('Invalid status'),
  validate
];
