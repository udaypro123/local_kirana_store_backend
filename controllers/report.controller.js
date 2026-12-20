import Bill from '../models/Bill.models.js';
import Product from '../models/Product.models.js';
import Customer from '../models/Customer.models.js';
import Payment from '../models/Payment.models.js';
import mongoose from 'mongoose';

// Helper to get ObjectId
const toObjId = (id) => mongoose.Types.ObjectId.createFromHexString(id.toString());

// @desc    Get dashboard summary
// @route   GET /api/reports/dashboard
export const getDashboard = async (req, res) => {
  try {
    const shopId = toObjId(req.user.shop);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const [todaySales, weekSales, monthSales, totalCredit, topProducts, lowStock, profitData] = await Promise.all([
      // Today's sales
      Bill.aggregate([
        { $match: { shop: shopId, status: 'completed', createdAt: { $gte: today, $lt: tomorrow } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      // Weekly sales
      Bill.aggregate([
        { $match: { shop: shopId, status: 'completed', createdAt: { $gte: weekAgo } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      // Monthly sales
      Bill.aggregate([
        { $match: { shop: shopId, status: 'completed', createdAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
      ]),
      // Total credit outstanding
      Customer.aggregate([
        { $match: { shop: shopId, totalCredit: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$totalCredit' }, count: { $sum: 1 } } }
      ]),
      // Derive sold quantities from completed bills so cancellations/refunds and
      // older counter drift cannot inflate the dashboard.
      Bill.aggregate([
        { $match: { shop: shopId, status: 'completed' } },
        { $unwind: '$items' },
        { $match: { 'items.product': { $ne: null } } },
        {
          $group: {
            _id: '$items.product',
            totalSold: { $sum: '$items.quantity' }
          }
        },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: '_id',
            as: 'product'
          }
        },
        { $unwind: '$product' },
        { $match: { 'product.shop': shopId, 'product.isActive': true } },
        {
          $project: {
            _id: '$product._id',
            name: '$product.name',
            totalSold: 1,
            sellingPrice: '$product.sellingPrice',
            stock: '$product.stock'
          }
        },
        { $sort: { totalSold: -1, name: 1 } },
        { $limit: 10 }
      ]),
      // Low stock alerts
      Product.find({
        shop: req.user.shop,
        isActive: true,
        $expr: { $lte: ['$stock', '$minStockAlert'] }
      })
        .select('name stock minStockAlert unit')
        .sort({ stock: 1 })
        .limit(10),
      Bill.aggregate([
        { $match: { shop: shopId, status: 'completed', createdAt: { $gte: monthStart } } },
        { $unwind: '$items' },
        {
          $lookup: {
            from: 'products',
            localField: 'items.product',
            foreignField: '_id',
            as: 'productInfo'
          }
        },
        { $unwind: { path: '$productInfo', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: null,
            revenue: { $sum: '$items.total' },
            cost: {
              $sum: {
                $multiply: [
                  { $ifNull: ['$productInfo.purchasePrice', 0] },
                  '$items.quantity'
                ]
              }
            }
          }
        }
      ])
    ]);

    res.json({
      success: true,
      data: {
        todaySale: {
          amount: todaySales[0]?.total || 0,
          billCount: todaySales[0]?.count || 0
        },
        weeklySale: {
          amount: weekSales[0]?.total || 0,
          billCount: weekSales[0]?.count || 0
        },
        monthlySale: {
          amount: monthSales[0]?.total || 0,
          billCount: monthSales[0]?.count || 0
        },
        creditOutstanding: {
          amount: totalCredit[0]?.total || 0,
          customers: totalCredit[0]?.count || 0
        },
        profitEstimation: {
          revenue: profitData[0]?.revenue || 0,
          cost: profitData[0]?.cost || 0,
          profit: (profitData[0]?.revenue || 0) - (profitData[0]?.cost || 0)
        },
        topProducts,
        lowStockAlerts: lowStock
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get sales report
// @route   GET /api/reports/sales
export const getSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'day' } = req.query;
    const shopId = toObjId(req.user.shop);

    const matchQuery = { shop: shopId, status: 'completed' };
    if (startDate) matchQuery.createdAt = { $gte: new Date(startDate) };
    if (endDate) {
      matchQuery.createdAt = matchQuery.createdAt || {};
      matchQuery.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    let dateFormat;
    if (groupBy === 'day') dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
    else if (groupBy === 'week') dateFormat = { $isoWeek: '$createdAt' };
    else dateFormat = { $dateToString: { format: '%Y-%m', date: '$createdAt' } };

    const sales = await Bill.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: dateFormat,
          totalSales: { $sum: '$totalAmount' },
          totalBills: { $sum: 1 },
          avgBillValue: { $avg: '$totalAmount' },
          cashSales: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'cash'] }, '$totalAmount', 0] } },
          upiSales: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'upi'] }, '$totalAmount', 0] } },
          creditSales: { $sum: { $cond: ['$isCredit', '$dueAmount', 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({ success: true, data: sales });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get category-wise sales
// @route   GET /api/reports/category-sales
export const getCategorySales = async (req, res) => {
  try {
    const shopId = toObjId(req.user.shop);
    const { startDate, endDate } = req.query;

    const matchQuery = { shop: shopId, status: 'completed' };
    if (startDate || endDate) {
      matchQuery.createdAt = {};
      if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
      if (endDate) matchQuery.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    const sales = await Bill.aggregate([
      { $match: matchQuery },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'productInfo'
        }
      },
      { $unwind: { path: '$productInfo', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'categories',
          localField: 'productInfo.category',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      { $unwind: { path: '$categoryInfo', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$categoryInfo.name',
          totalSales: { $sum: '$items.total' },
          totalQuantity: { $sum: '$items.quantity' }
        }
      },
      { $sort: { totalSales: -1 } }
    ]);

    res.json({ success: true, data: sales });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get payment breakup
// @route   GET /api/reports/payments
export const getPaymentReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const match = { shop: toObjId(req.user.shop) };
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate);
      if (endDate) match.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    const payments = await Payment.aggregate([
      { $match: match },
      {
        $group: {
          _id: { type: '$type', method: '$method' },
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.type': 1, '_id.method': 1 } }
    ]);

    res.json({ success: true, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
