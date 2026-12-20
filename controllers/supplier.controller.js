import Supplier from '../models/Supplier.models.js';
import Payment from '../models/Payment.models.js';
import controllerError from '../utils/controllerError.js';
import searchPattern from '../utils/searchPattern.js';

// @desc    Get all suppliers
export const getSuppliers = async (req, res) => {
  try {
    const { search } = req.query;
    const query = { shop: req.user.shop };
    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { name: pattern },
        { phone: pattern }
      ];
    }
    const suppliers = await Supplier.find(query).sort({ name: 1 });
    res.json({ success: true, data: suppliers });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Create supplier
export const createSupplier = async (req, res) => {
  try {
    req.body.shop = req.user.shop;
    const supplier = await Supplier.create(req.body);

    res.status(201).json({
      success: true,
      message: 'Supplier added',
      data: supplier
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Update supplier
export const updateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, shop: req.user.shop },
      req.body,
      { new: true, runValidators: true }
    );
    if (!supplier) return res.status(404).json({ success: false, message: 'Supplier not found' });
    res.json({ success: true, message: 'Supplier updated', data: supplier });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Delete supplier
export const deleteSupplier = async (req, res) => {
  try {
    await Supplier.findOneAndDelete({ _id: req.params.id, shop: req.user.shop });
    res.json({ success: true, message: 'Supplier deleted' });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Get supplier payment history
export const getSupplierPayments = async (req, res) => {
  try {
    const payments = await Payment.find({
      shop: req.user.shop,
      supplier: req.params.id
    }).sort({ createdAt: -1 });
    res.json({ success: true, data: payments });
  } catch (error) {
    return controllerError(res, error);
  }
};
