import { body } from 'express-validator';
import validate from '../middleware/validate.middleware.js';

export const registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid 10-digit mobile number required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('latitude').optional().isFloat({ min: -90, max: 90 }).withMessage('Valid latitude is required'),
  body('longitude').optional().isFloat({ min: -180, max: 180 }).withMessage('Valid longitude is required'),
  validate
];

export const loginValidation = [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid phone number required'),
  body('password').notEmpty().withMessage('Password is required'),
  validate
];

export const sendOtpValidation = [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid phone number required'),
  validate
];

export const verifyOtpValidation = [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid phone number required'),
  body('otp').isLength({ min: 6, max: 6 }).isNumeric().withMessage('OTP must be 6 digits'),
  validate
];

export const forgotPasswordValidation = [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid phone number required'),
  body('otp').isLength({ min: 6, max: 6 }).isNumeric().withMessage('OTP must be 6 digits'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  validate
];

export const updateLocationValidation = [
  body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude is required'),
  body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude is required'),
  validate
];

export const updateLocationFromAddressValidation = [
  body('street').optional({ checkFalsy: true }).trim().isLength({ max: 200 }),
  body('city').trim().notEmpty().isLength({ max: 100 }),
  body('state').optional({ checkFalsy: true }).trim().isLength({ max: 100 }),
  body('pincode').optional({ checkFalsy: true }).matches(/^\d{6}$/),
  validate
];

export const createAccountValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid phone number required'),
  body('accountType').isIn(['shopowner', 'supplier', 'staff']).withMessage('accountType must be shopowner, supplier or staff'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('permissions').optional().isArray().withMessage('permissions must be an array'),
  body('shopName').optional().trim(),
  validate
];

export const changePasswordValidation = [
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  validate
];
