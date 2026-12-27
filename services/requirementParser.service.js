import Product from '../models/Product.models.js';
import sharp from 'sharp';

const normalizeText = (text) => text
  .replace(/\r/g, '\n')
  .replace(/;/g, '\n')
  .replace(/•/g, '\n')
  .replace(/\u00a0/g, ' ')
  .trim();

const UNIT_PATTERN = 'kg|g|gm|ltr|liter|litre|ml|piece|pieces|pack|packs|box|dozen|pcs';

const buildTableRowsFromOCR = (ocrResult) => {
  const words = ocrResult?.data?.words;
  if (!Array.isArray(words) || words.length === 0) return '';

  const rowGroups = [];
  words
    .filter((word) => word.text?.trim())
    .sort((a, b) => {
      const yDiff = (a.bbox?.y0 || 0) - (b.bbox?.y0 || 0);
      return yDiff || (a.bbox?.x0 || 0) - (b.bbox?.x0 || 0);
    })
    .forEach((word) => {
      const yCenter = ((word.bbox?.y0 || 0) + (word.bbox?.y1 || 0)) / 2;
      let row = rowGroups[rowGroups.length - 1];
      if (!row || Math.abs(row.yCenter - yCenter) > 18) {
        row = { yCenter, words: [] };
        rowGroups.push(row);
      }
      row.words.push(word);
    });

  return rowGroups
    .map((row) => row.words
      .sort((a, b) => (a.bbox?.x0 || 0) - (b.bbox?.x0 || 0))
      .map((word) => word.text.trim())
      .join(' '))
    .join('\n');
};

export const extractRequirementText = async (file) => {
  if (!file) throw new Error('Upload a requirement file');

  if (
    file.mimetype.startsWith('text/') ||
    file.mimetype === 'application/json' ||
    file.mimetype === 'text/csv'
  ) {
    return normalizeText(file.buffer.toString('utf8'));
  }

  if (file.mimetype.startsWith('image/')) {
    const { createWorker } = await import('tesseract.js');
    const preparedImage = await sharp(file.buffer)
      .rotate()
      .resize({ width: 2800, withoutEnlargement: true })
      .grayscale()
      .normalize()
      .threshold(160)
      .png()
      .toBuffer();

    const sparseWorker = await createWorker('eng', 1, {}, {
      tessedit_pageseg_mode: '11'
    });
    let sparseResult;
    try {
      sparseResult = await sparseWorker.recognize(preparedImage);
    } finally {
      await sparseWorker.terminate();
    }

    const tableWorker = await createWorker('eng', 1, {}, {
      tessedit_pageseg_mode: '6'
    });
    let tableResult;
    try {
      tableResult = await tableWorker.recognize(preparedImage);
    } finally {
      await tableWorker.terminate();
    }

    const sparseLines = normalizeText(sparseResult?.data?.text || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const noiseNames = new Set([
      'S.No.', 'S.No', 'Item Name', 'Quantity', 'Unit',
      'Mem Name', 'MemMName'
    ]);
    const itemNames = sparseLines.filter((line) =>
      !noiseNames.has(line) &&
      !/^\d+(?:\.\d+)?$/.test(line) &&
      !/^(kg|g|gm|ltr|litre|liter|ml|pack|piece|pieces|box|dozen|pcs)$/i.test(line)
    );

    const tableLines = normalizeText(tableResult?.data?.text || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const quantityByRow = new Map();
    tableLines.forEach((line) => {
      const serialMatch = line.match(/^["“]?\s*(\d{1,2})\b/);
      const qtyUnitMatch = line.match(/(?:\||\[)\s*(\d+(?:\.\d+)?)\s*(?:\||\[|\])\s*(kg|g|gm|ltr|litre|liter|ml|pack|piece|pieces|box|dozen|pcs|ig|kq|kr|lt)\b/i);
      if (serialMatch && qtyUnitMatch) {
        const rawUnit = qtyUnitMatch[2].toLowerCase();
        const unit = ['ig', 'kq', 'kr'].includes(rawUnit)
          ? 'kg'
          : rawUnit === 'lt'
            ? 'ltr'
            : rawUnit;
        quantityByRow.set(Number(serialMatch[1]), {
          quantity: qtyUnitMatch[1],
          unit
        });
      }
    });

    const mergedLines = itemNames.map((name, index) => {
      const rowNumber = index + 1;
      const quantity = quantityByRow.get(rowNumber);
      return quantity
        ? `${name} | ${quantity.quantity} | ${quantity.unit}`
        : `${name} | 1 | piece`;
    });

    const text = mergedLines.length
      ? mergedLines.join('\n')
      : normalizeText(tableResult?.data?.text || sparseResult?.data?.text || '');
    if (!text) throw new Error('No readable text found in the uploaded image');
    return text;
  }

  throw new Error('Supported uploads: TXT, CSV, JPG, PNG, or WebP');
};

export const parseRequirementItems = async (text, shopId) => {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const products = await Product.find({
    shop: shopId,
    isActive: true,
    stock: { $gt: 0 }
  }).select('name nameHi subProductNames unit sellingPrice stock');

  const candidates = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const items = [];
  for (const candidate of candidates) {
    const pipeParts = candidate.split('|').map((part) => part.trim()).filter(Boolean);
    if (pipeParts.length >= 3) {
      const name = pipeParts[0].replace(/^\d{1,2}[\s.:-]*/, '').trim();
      const quantity = pipeParts[1].replace(/[^0-9.]/g, '').trim() || '1';
      if (name.length >= 2) {
        const lowerName = name.toLowerCase();
        const matchedProduct = products.find((product) => [
          product.name,
          product.nameHi,
          ...(product.subProductNames || [])
        ].some((alias) => {
          const lowerAlias = String(alias || '').toLowerCase();
          return lowerAlias && (lowerName.includes(lowerAlias) || lowerAlias.includes(lowerName));
        }));
        items.push({
          name: matchedProduct?.name || name,
          quantity,
          notes: matchedProduct
            ? `₹${matchedProduct.sellingPrice}/${matchedProduct.unit || 'piece'} (Shop stock: ${matchedProduct.stock})`
            : undefined
        });
      }
      continue;
    }

    let cleaned = candidate
      .replace(/^\s*(item|product|name|qty|quantity)\s*[:.-]*\s*/i, '')
      .replace(/[•*-]\s*/g, '')
      .trim();

    if (!cleaned) continue;

    let quantity = '1';
    let name = cleaned;
    const quantityPatterns = [
      /^(\d+(?:\.\d+)?)\s*(kg|g|gm|ltr|liter|litre|ml|piece|pieces|pack|packs|box|dozen|pcs|किलो|ग्राम|लीटर|पीस|पैक)?\s*(?:का|की|के)?\s*(.+)$/i,
      /^(.+?)\s*(?:x|×)\s*(\d+(?:\.\d+)?)\s*(.*)$/i,
      /^(.+?)\s+(\d+(?:\.\d+)?)\s*(kg|g|gm|ltr|liter|litre|ml|piece|pieces|pack|packs|box|dozen)?$/i
    ];

    for (let patternIndex = 0; patternIndex < quantityPatterns.length; patternIndex += 1) {
      const pattern = quantityPatterns[patternIndex];
      const match = cleaned.match(pattern);
      if (match) {
        if (patternIndex === 0) {
          quantity = match[1].trim();
          name = match[4]?.trim() || match[3]?.trim() || match[0];
        } else {
          name = match[1].trim();
          quantity = match[2].trim();
        }
        break;
      }
    }

    const lowerName = name.toLowerCase();
    const matchedProduct = products.find((product) => [
      product.name,
      product.nameHi,
      ...(product.subProductNames || [])
    ].some((alias) => {
      const lowerAlias = String(alias || '').toLowerCase();
      return lowerAlias && (lowerName.includes(lowerAlias) || lowerAlias.includes(lowerName));
    }));

    if (matchedProduct) {
      name = matchedProduct.name;
    }

    if (name.length >= 2) {
      items.push({
        name,
        quantity,
        notes: matchedProduct ? `₹${matchedProduct.sellingPrice}/${matchedProduct.unit || 'piece'} (Shop stock: ${matchedProduct.stock})` : undefined
      });
    }
  }

  return items;
};
