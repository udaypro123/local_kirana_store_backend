import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const createRequestValidation = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name is required'),
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid 10-digit mobile number required'),
  body('shopName').trim().isLength({ min: 2, max: 200 }).withMessage('Shop name is required'),
  body('city').trim().isLength({ min: 2, max: 100 }).withMessage('City is required'),
  body('businessCategory').optional({ checkFalsy: true }).trim().isLength({ max: 100 }),
  body('message').optional({ checkFalsy: true }).trim().isLength({ max: 1000 }),
  validate
];

export const updateRequestStatusValidation = [
  body('status').isIn(['pending', 'approved', 'rejected']).withMessage('Invalid request status'),
  body('reviewNote').optional({ checkFalsy: true }).trim().isLength({ max: 500 }),
  validate
];
