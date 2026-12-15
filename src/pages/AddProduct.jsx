import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Fade,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  InputAdornment,
  CircularProgress,
  Autocomplete,
  useTheme,
  useMediaQuery,
  Alert,
  Stack,
  Avatar,
  Card,
  CardContent,
  IconButton
} from '@mui/material';
import CategoryIcon from '@mui/icons-material/Category';
import BrandingWatermarkIcon from '@mui/icons-material/BrandingWatermark';
import ColorLensIcon from '@mui/icons-material/ColorLens';
import InventoryIcon from '@mui/icons-material/Inventory';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import StorefrontIcon from '@mui/icons-material/Storefront';
import QrCodeIcon from '@mui/icons-material/QrCode';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DeleteIcon from '@mui/icons-material/Delete';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import * as XLSX from 'xlsx';
import API from '../api/api';

const NEW_VENDOR = '__add_new_vendor__';
import { currencyPrefix } from '../utils/businessProfile';
import { useDarkMode } from '../context/DarkModeContext';

const defaultCategories = [
  'Wall Light',
  'Ceiling Light',
  'Electrical Equipment',
  'Breakers',
  'Volt Meter'
];

const PRODUCT_IMPORT_COLUMNS = [
  'name', 'category', 'subCategory', 'brand', 'vendor',
  'vendorCompanyName', 'vendorContactPerson', 'vendorEmail', 'vendorPhone',
  'vendorStreet', 'vendorCity', 'vendorState', 'vendorCountry', 'vendorPostalCode',
  'vendorWebsite', 'vendorTaxNumber', 'vendorPaymentTerms', 'vendorPreferredCurrency', 'vendorNotes',
  'color',
  'costPerPiece', 'sellingPerPiece', 'cartonQuantity', 'piecesPerCarton',
  'losePieces', 'SKU', 'image', 'imageFileName', 'warrantyMonths', 'warehouseAddress',
];

const IMPORTED_VENDOR_NOTE = '[StockFlow Excel Import - New Vendor]';

const AddProduct = ({ onCategoryAdded }) => {
  const [form, setForm] = useState({
    name: '',
    category: '',
    subCategory: '',
    brand: '',
    vendor: '',
    color: '',
    costPerPiece: '',
    sellingPerPiece: '',
    cartonQuantity: '',
    piecesPerCarton: '',
    losePieces: '',
    SKU: '',
    image: '',
    warrantyMonths: '12',
    warehouseAddress: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [categories, setCategories] = useState(() => {
    // Load categories from localStorage or use defaults
    const savedCategories = localStorage.getItem('productCategories');
    return savedCategories ? JSON.parse(savedCategories) : defaultCategories;
  });
  const [brands, setBrands] = useState([]);
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [vendors, setVendors] = useState([]);
  const [excelFile, setExcelFile] = useState(null);
  const [bulkImageFiles, setBulkImageFiles] = useState([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkSummary, setBulkSummary] = useState('');
  const [bulkErrors, setBulkErrors] = useState([]);

  // Fetch vendors and categories on component mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch vendors
        const vendorsRes = await API.get('/vendors');
        setVendors(Array.isArray(vendorsRes.data) ? vendorsRes.data : vendorsRes.data?.vendors || []);
        
        // Fetch products to get existing categories and brands
        const productsRes = await API.get('/products');
        const products = Array.isArray(productsRes.data) ? productsRes.data : productsRes.data?.products;
        if (!Array.isArray(products)) throw new Error(productsRes.data?.message || 'Products response was not a list');
        const productCategories = Array.from(new Set(products.map(p => p.category).filter(Boolean)));
        const productBrands = Array.from(new Set(products.map(p => p.brand).filter(Boolean)));
        
        // Get saved categories from localStorage
        const savedCategories = localStorage.getItem('productCategories');
        const userAddedCategories = savedCategories ? JSON.parse(savedCategories) : [];
        
        // Combine all categories and remove duplicates
        const allCategories = Array.from(new Set([
          ...defaultCategories,
          ...productCategories,
          ...userAddedCategories
        ]));
        
        setCategories(allCategories);
        setBrands(productBrands);
        
      } catch (err) {
        console.error('Error fetching data:', err);
        setVendors([]);
      }
    };
    fetchData();
  }, []);

  const handleChange = e => {
    // "Add new vendor" in the vendor list opens a quick form instead of selecting.
    if (e.target.name === 'vendor' && e.target.value === NEW_VENDOR) {
      setNewVendor({ open: true, name: '', phone: '', saving: false, error: '' });
      return;
    }
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // A new business has no vendors yet; let them add one without leaving this form.
  const [newVendor, setNewVendor] = useState({ open: false, name: '', phone: '', saving: false, error: '' });
  const saveNewVendor = async () => {
    const name = newVendor.name.trim();
    if (!name) return;
    setNewVendor((current) => ({ ...current, saving: true, error: '' }));
    try {
      const res = await API.post('/vendors', { vendorName: name, companyName: name, phone: newVendor.phone.trim() || undefined });
      setVendors((current) => [...current, res.data]);
      setForm((current) => ({ ...current, vendor: res.data.companyName || res.data.vendorName || name }));
      setNewVendor({ open: false, name: '', phone: '', saving: false, error: '' });
    } catch (error) {
      setNewVendor((current) => ({ ...current, saving: false, error: error.response?.data?.message || 'Could not add the vendor.' }));
    }
  };

  const handleImageChange = e => {
    setImageFile(e.target.files[0]);
  };

  const handleImageUpload = async () => {
    if (!imageFile) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('image', imageFile);
    try {
      const res = await API.post('/upload', formData, {
        headers: {
'Content-Type': 'multipart/form-data',
        },
      });
      setForm(prev => ({ ...prev, image: res.data.url }));
      setUploading(false);
      setError('');
    } catch (err) {
      setError('Image upload failed');
      setUploading(false);
    }
  };

  const generateSKU = (name = '') => {
    const prefix = (String(name).trim().slice(0, 3) || 'PRD').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
    const timestamp = Date.now().toString().slice(-6);
    return `${prefix}-${randomPart}-${timestamp}`;
  };

  const downloadProductTemplate = () => {
    const workbook = XLSX.utils.book_new();
    const productsSheet = XLSX.utils.aoa_to_sheet([PRODUCT_IMPORT_COLUMNS]);
    productsSheet['!cols'] = PRODUCT_IMPORT_COLUMNS.map((column) => ({ wch: Math.max(18, column.length + 4) }));
    XLSX.utils.book_append_sheet(workbook, productsSheet, 'Products');

    const instructions = [
      ['StockFlow Product Import Instructions'],
      ['Fill one product per row in the Products sheet. Do not rename the column headers.'],
      ['Required: name, category, vendor, costPerPiece, sellingPerPiece.'],
      ['Opening stock with a positive quantity and cost is posted to Inventory and Opening Balance Equity automatically.'],
      ['Optional numeric fields default to 0; warrantyMonths defaults to 12. Leave SKU blank to generate one automatically.'],
      ['If a vendor is not in StockFlow, it is created automatically. Add vendor details in the vendorCompanyName, vendorEmail, vendorPhone, vendorStreet, vendorCity, vendorCountry and other vendor* columns.'],
      ['Vendor details can be repeated on product rows; non-empty details are combined by vendor name. Any missing details are flagged in the Vendor list for completion.'],
      ['For images, provide a public image URL in image, or put the image filename in imageFileName and select that image during upload.'],
      ['Image filenames must match exactly, for example: bulb-001.jpg. Supported images are uploaded to StockFlow before the product is created.'],
      ['The import reports each failed row. Products that succeeded are kept even if another row fails.'],
    ];
    const instructionsSheet = XLSX.utils.aoa_to_sheet(instructions);
    instructionsSheet['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');
    XLSX.writeFile(workbook, 'stockflow-products-template.xlsx');
  };

  const handleBulkProductImport = async () => {
    if (!excelFile) return;
    setBulkUploading(true);
    setBulkSummary('');
    setBulkErrors([]);

    try {
      const workbook = XLSX.read(await excelFile.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets.Products || workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error('Excel file does not contain a Products sheet.');

      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true });
      if (!rows.length) throw new Error('The Products sheet has no product rows.');

      const imageFilesByName = new Map(bulkImageFiles.map((file) => [file.name.toLowerCase(), file]));
      const uploadedImageUrls = new Map();
      const failures = [];
      let addedCount = 0;
      const createdVendorNames = [];
      const getValue = (row, ...aliases) => {
        const normalized = new Map(Object.entries(row).map(([key, value]) => [
          key.replace(/[^a-z0-9]/gi, '').toLowerCase(), value,
        ]));
        for (const alias of aliases) {
          const value = normalized.get(alias.replace(/[^a-z0-9]/gi, '').toLowerCase());
          if (value !== undefined && value !== null && String(value).trim() !== '') return value;
        }
        return '';
      };
      const numberValue = (value, fieldName, rowNumber, defaultValue = 0) => {
        if (value === '' || value === null || value === undefined) return defaultValue;
        const parsed = Number(String(value).replace(/,/g, '').trim());
        if (!Number.isFinite(parsed) || parsed < 0) {
          throw new Error(`Row ${rowNumber}: ${fieldName} must be a valid non-negative number.`);
        }
        return parsed;
      };

      const getVendorKey = (name) => String(name || '').trim().toLocaleLowerCase();
      const vendorDetailsByName = new Map();
      rows.forEach((row) => {
        const vendorName = String(getValue(row, 'vendor', 'vendorName')).trim();
        const key = getVendorKey(vendorName);
        if (!key) return;
        const details = vendorDetailsByName.get(key) || {};
        const fields = {
          companyName: getValue(row, 'vendorCompanyName'),
          contactPerson: getValue(row, 'vendorContactPerson'),
          email: getValue(row, 'vendorEmail'),
          phone: getValue(row, 'vendorPhone'),
          street: getValue(row, 'vendorStreet'),
          city: getValue(row, 'vendorCity'),
          state: getValue(row, 'vendorState'),
          country: getValue(row, 'vendorCountry'),
          postalCode: getValue(row, 'vendorPostalCode'),
          website: getValue(row, 'vendorWebsite'),
          taxNumber: getValue(row, 'vendorTaxNumber'),
          paymentTerms: getValue(row, 'vendorPaymentTerms'),
          preferredCurrency: getValue(row, 'vendorPreferredCurrency'),
          vendorNotes: getValue(row, 'vendorNotes'),
        };
        Object.entries(fields).forEach(([field, value]) => {
          if (!String(details[field] || '').trim() && String(value || '').trim()) details[field] = String(value).trim();
        });
        vendorDetailsByName.set(key, details);
      });

      const vendorResponse = await API.get('/vendors');
      const vendorData = Array.isArray(vendorResponse.data)
        ? vendorResponse.data
        : vendorResponse.data?.vendors;
      if (!Array.isArray(vendorData)) throw new Error('Could not load the current vendor list.');
      const latestVendors = vendorData;
      const vendorMap = new Map();
      latestVendors.forEach((vendorRecord) => {
        [vendorRecord.vendorName, vendorRecord.companyName].forEach((name) => {
          const key = getVendorKey(name);
          if (key) vendorMap.set(key, vendorRecord);
        });
      });
      const addedVendors = [];

      const productsResponse = await API.get('/products');
      const productsData = Array.isArray(productsResponse.data)
        ? productsResponse.data
        : productsResponse.data?.products;
      if (!Array.isArray(productsData)) throw new Error('Could not load the current product list.');
      const normalizeProductKey = (value) => String(value || '').trim().toLocaleLowerCase();
      const productVendorName = (product) => typeof product.vendor === 'object'
        ? product.vendor.companyName || product.vendor.vendorName || ''
        : product.vendor || product.vendorName || '';
      const existingProductKeys = new Set(productsData.map((product) =>
        `${normalizeProductKey(product.name)}::${normalizeProductKey(productVendorName(product))}`
      ));
      const existingSkus = new Set(productsData.map((product) => normalizeProductKey(product.SKU)).filter(Boolean));
      let skippedCount = 0;

      for (let index = 0; index < rows.length; index += 1) {
        const rowNumber = index + 2;
        try {
          const name = String(getValue(rows[index], 'name', 'productName')).trim();
          const category = String(getValue(rows[index], 'category')).trim();
          const vendor = String(getValue(rows[index], 'vendor', 'vendorName')).trim();
          if (!name || !category || !vendor) {
            throw new Error(`Row ${rowNumber}: name, category, and vendor are required.`);
          }

          const cartonQuantity = numberValue(getValue(rows[index], 'cartonQuantity'), 'cartonQuantity', rowNumber);
          const piecesPerCarton = numberValue(getValue(rows[index], 'piecesPerCarton'), 'piecesPerCarton', rowNumber);
          const losePieces = numberValue(getValue(rows[index], 'losePieces'), 'losePieces', rowNumber);
          const costPerPiece = numberValue(getValue(rows[index], 'costPerPiece'), 'costPerPiece', rowNumber);
          const sellingPerPiece = numberValue(getValue(rows[index], 'sellingPerPiece'), 'sellingPerPiece', rowNumber);
          const totalPieces = cartonQuantity * piecesPerCarton + losePieces;
          const imageFileName = String(getValue(rows[index], 'imageFileName', 'imageFile')).trim().toLowerCase();
          let image = String(getValue(rows[index], 'image', 'imageUrl')).trim();

          if (imageFileName) {
            const imageFile = imageFilesByName.get(imageFileName);
            if (!imageFile) throw new Error(`Row ${rowNumber}: image file "${imageFileName}" was not selected.`);
            if (!uploadedImageUrls.has(imageFileName)) {
              const formData = new FormData();
              formData.append('image', imageFile);
              const uploadResponse = await API.post('/upload', formData);
              const imageUrl = uploadResponse.data?.url;
              if (!imageUrl) throw new Error(`Row ${rowNumber}: image upload did not return an image URL.`);
              uploadedImageUrls.set(imageFileName, imageUrl);
            }
            image = uploadedImageUrls.get(imageFileName);
          }

          const vendorKey = getVendorKey(vendor);
          if (!vendorMap.has(vendorKey)) {
            const details = vendorDetailsByName.get(vendorKey) || {};
            const vendorNotes = [
              IMPORTED_VENDOR_NOTE,
              'Created from product Excel import. Complete company, contact, email, phone, and address details in the Vendor list.',
              details.vendorNotes,
            ].filter(Boolean).join(' ');
            const createVendorResponse = await API.post('/vendors', {
              vendorName: vendor,
              companyName: details.companyName || '',
              contactPerson: details.contactPerson || '',
              email: details.email || '',
              phone: details.phone || '',
              address: {
                street: details.street || '',
                city: details.city || '',
                state: details.state || '',
                country: details.country || '',
                postalCode: details.postalCode || '',
              },
              website: details.website || '',
              taxNumber: details.taxNumber || '',
              paymentTerms: details.paymentTerms || '',
              preferredCurrency: details.preferredCurrency || 'USD',
              notes: vendorNotes,
              status: 'Active',
            });
            const createdVendor = createVendorResponse.data?.vendor || createVendorResponse.data;
            const vendorRecord = {
              ...createdVendor,
              vendorName: createdVendor?.vendorName || vendor,
              notes: createdVendor?.notes || vendorNotes,
            };
            vendorMap.set(vendorKey, vendorRecord);
            if (vendorRecord.companyName) vendorMap.set(getVendorKey(vendorRecord.companyName), vendorRecord);
            addedVendors.push(vendorRecord);
            createdVendorNames.push(vendor);
          }

          const SKU = String(getValue(rows[index], 'SKU', 'sku')).trim() || generateSKU(name);
          const productKey = `${normalizeProductKey(name)}::${normalizeProductKey(vendor)}`;
          if (existingSkus.has(normalizeProductKey(SKU)) || existingProductKeys.has(productKey)) {
            skippedCount += 1;
            continue;
          }

          await API.post('/products', {
            name,
            category,
            subCategory: String(getValue(rows[index], 'subCategory', 'subcategory')).trim(),
            brand: String(getValue(rows[index], 'brand', 'company')).trim(),
            vendor,
            color: String(getValue(rows[index], 'color')).trim(),
            costPerPiece,
            costPerCarton: piecesPerCarton * costPerPiece,
            sellingPerPiece,
            sellingPerCarton: piecesPerCarton * sellingPerPiece,
            cartonQuantity,
            piecesPerCarton,
            losePieces,
            stockQuantity: cartonQuantity + (losePieces > 0 ? 1 : 0),
            totalPieces,
            perPieceProfit: sellingPerPiece - costPerPiece,
            totalUnitProfit: (sellingPerPiece - costPerPiece) * totalPieces,
            totalUnitCost: costPerPiece * totalPieces,
            SKU,
            image,
            warrantyMonths: numberValue(getValue(rows[index], 'warrantyMonths'), 'warrantyMonths', rowNumber, 12),
            warehouseAddress: String(getValue(rows[index], 'warehouseAddress')).trim(),
          });
          addedCount += 1;
          existingSkus.add(normalizeProductKey(SKU));
          existingProductKeys.add(productKey);
        } catch (rowError) {
          failures.push(rowError.message || `Row ${rowNumber}: product could not be added.`);
        }
      }

      if (addedVendors.length) setVendors((current) => [...current, ...addedVendors]);
      const vendorSummary = createdVendorNames.length
        ? ` New vendors added: ${[...new Set(createdVendorNames)].join(', ')}. Complete their details in View Vendors.`
        : '';
      const skippedSummary = skippedCount ? ` ${skippedCount} existing product${skippedCount === 1 ? '' : 's'} skipped.` : '';
      setBulkSummary(`${addedCount} product${addedCount === 1 ? '' : 's'} added successfully.${skippedSummary}${failures.length ? ` ${failures.length} row${failures.length === 1 ? '' : 's'} failed.` : ''}${vendorSummary}`);
      setBulkErrors(failures);
    } catch (importError) {
      setBulkErrors([importError.message || 'Could not read this Excel file.']);
    } finally {
      setBulkUploading(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (imageFile && !form.image) {
      setError('Please upload the image first');
      return;
    }
    try {
      // Calculate stockQuantity, totalPieces, analytics
      const cartonQty = Number(form.cartonQuantity) || 0;
      const piecesPerCarton = Number(form.piecesPerCarton) || 0;
      const losePieces = Number(form.losePieces) || 0;
      const totalPieces = (cartonQty * piecesPerCarton) + losePieces;
      const stockQuantity = cartonQty + (losePieces > 0 ? 1 : 0);
      const costPerPiece = Number(form.costPerPiece) || 0;
      const costPerCarton = (piecesPerCarton * costPerPiece) || 0; // cost of ONE carton
      const sellingPerPiece = Number(form.sellingPerPiece) || 0;
      const sellingPerCarton = (piecesPerCarton * sellingPerPiece) || 0;
      const perPieceProfit = sellingPerPiece - costPerPiece;
      const totalUnitProfit = perPieceProfit * totalPieces;
      const totalUnitCost = costPerPiece * totalPieces;

      const skuValue = String(form.SKU || '').trim() || generateSKU(form.name);

      await API.post(
        '/products',
        {
          name: form.name,
          category: form.category,
          subCategory: form.subCategory,
          brand: form.brand,
          vendor: form.vendor,
          color: form.color,
          costPerPiece,
          costPerCarton,
          sellingPerPiece,
          sellingPerCarton,
          cartonQuantity: cartonQty,
          piecesPerCarton,
          losePieces,
          stockQuantity,
          totalPieces,
          perPieceProfit,
          totalUnitProfit,
          totalUnitCost,
          SKU: skuValue,
          image: form.image,
          warrantyMonths: String(form.warrantyMonths ?? '').trim() === '' ? 12 : (Number(form.warrantyMonths) || 0),
          warehouseAddress: form.warehouseAddress,
        },
      );
      setSuccess(`Product added successfully! SKU:${skuValue}`);
      setForm({
        name: '',
        category: '',
        subCategory: '',
        brand: '',
        vendor: '',
        color: '',
        costPerPiece: '',
        sellingPerPiece: '',
        cartonQuantity: '',
        piecesPerCarton: '',
        losePieces: '',
        SKU: '',
        image: '',
        warrantyMonths: '12',
        warehouseAddress: '',
      });
      setImageFile(null);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add product');
      setSuccess('');
    }
  };

  const handleAddCategory = () => {
    if (newCategory && !categories.includes(newCategory)) {
      const updatedCategories = [...categories, newCategory];
      setCategories(updatedCategories);
      localStorage.setItem('productCategories', JSON.stringify(updatedCategories));
      setNewCategory('');
      setAddCatOpen(false);
      if (onCategoryAdded) onCategoryAdded(newCategory);
    }
  };

  const theme = useTheme();
  const isSm = useMediaQuery(theme.breakpoints.down('sm'));
  const isMobile = isSm;
  const { darkMode } = useDarkMode();

  return (
    <Fade in timeout={500}>
      <Box sx={{ minHeight: '100vh' }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', minHeight: '100vh' }}>
          <Paper
            elevation={24}
            sx={{
              p: { xs: 3, sm: 4, md: 5 },
              borderRadius: { xs: 3, md: 4 },
              width: { xs: '100%', sm: '90%', md: '100%' },
              maxWidth: '1800px',
              background: darkMode ? 'rgba(30, 30, 30, 0.95)' : 'rgba(255, 255, 255, 0.98)',
              backdropFilter: 'blur(10px)',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(255, 255, 255, 0.2)',
              boxShadow: darkMode ? '0 20px 40px rgba(0, 0, 0, 0.5)' : '0 20px 40px rgba(0, 0, 0, 0.1)',
              mt: { xs: 2, sm: 4, md: 2 }
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', mb: { xs: 3, md: 4 }, textAlign: { xs: 'center', md: 'left' }, flexDirection: { xs: 'column', md: 'row' } }}>
              <Avatar sx={{ bgcolor: 'primary.main', width: { xs: 56, md: 64 }, height: { xs: 56, md: 64 }, mr: { xs: 0, md: 3 }, mb: { xs: 2, md: 0 } }}>
                <InventoryIcon sx={{ fontSize: { xs: 32, md: 36 } }} />
              </Avatar>
              <Box>
                <Typography
                  variant={isMobile ? 'h5' : 'h4'}
                  fontWeight={700}
                  color={darkMode ? 'primary.light' : 'primary.main'}
                  gutterBottom
                  sx={{
                    background: darkMode ? 'linear-gradient(45deg, #90caf9, #64b5f6)' : 'linear-gradient(45deg, #1976d2, #42a5f5)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text'
                  }}
                >
                  Add New Product
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: { xs: '0.875rem', md: '1rem' },
                    color: darkMode ? 'rgba(255, 255, 255, 0.75)' : 'text.secondary'
                  }}
                >
                  Enter product details to manage your inventory and pricing efficiently.
                </Typography>
              </Box>
            </Box>

            {success && (
              <Alert severity="success" sx={{ mb: 2 }}>
                {success}
              </Alert>
            )}
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <Card sx={{ mb: 3, borderRadius: 2, background: darkMode ? 'rgba(40, 40, 40, 0.8)' : 'background.paper' }}>
              <CardContent>
                <Typography variant="h6" fontWeight={600} gutterBottom>
                  Bulk Add Products from Excel
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Download the template and fill one product per row. Vendors missing from your list are added automatically and flagged as New Vendor; use the vendor detail columns to fill their profile. For product images, add a public image URL or provide the image filename and select the matching image files below.
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap">
                  <Button variant="outlined" startIcon={<FileDownloadIcon />} onClick={downloadProductTemplate}>
                    Download Excel Template
                  </Button>
                  <Button variant="outlined" component="label" startIcon={<UploadFileIcon />}>
                    {excelFile ? 'Change Excel File' : 'Choose Excel File'}
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      hidden
                      onChange={(event) => {
                        setExcelFile(event.target.files?.[0] || null);
                        setBulkSummary('');
                        setBulkErrors([]);
                      }}
                    />
                  </Button>
                  <Button variant="outlined" component="label" startIcon={<AttachFileIcon />}>
                    Select Product Images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(event) => setBulkImageFiles(Array.from(event.target.files || []))}
                    />
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={bulkUploading ? <CircularProgress size={18} color="inherit" /> : <UploadFileIcon />}
                    onClick={handleBulkProductImport}
                    disabled={!excelFile || bulkUploading}
                  >
                    {bulkUploading ? 'Adding Products…' : 'Upload & Add All'}
                  </Button>
                </Stack>
                {excelFile && (
                  <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                    Excel file: {excelFile.name}
                  </Typography>
                )}
                {bulkImageFiles.length > 0 && (
                  <Typography variant="caption" display="block">
                    {bulkImageFiles.length} product image file{bulkImageFiles.length === 1 ? '' : 's'} selected.
                  </Typography>
                )}
                {bulkSummary && <Alert severity={bulkErrors.length ? 'warning' : 'success'} sx={{ mt: 2 }}>{bulkSummary}</Alert>}
                {bulkErrors.length > 0 && (
                  <Alert severity="error" sx={{ mt: 1 }}>
                    <ul style={{ margin: 0, paddingLeft: 20 }}>
                      {bulkErrors.map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}
                    </ul>
                  </Alert>
                )}
              </CardContent>
            </Card>

            <form onSubmit={handleSubmit}>
              <Grid container spacing={{ xs: 2, sm: 3 }}>
                <Grid item xs={12}>
                  <Card
                    sx={{
                      mb: 2,
                      borderRadius: 2,
                      boxShadow: darkMode ? '0 2px 8px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.05)',
                      background: darkMode ? 'rgba(40, 40, 40, 0.8)' : 'background.paper'
                    }}
                  >
                    <CardContent sx={{ p: { xs: 2, md: 3 } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <InventoryIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                        <Typography variant="h6" fontWeight={600} color="text.primary">
                          Product Details
                        </Typography>
                      </Box>
                      <Alert severity="info" sx={{ mb: 2 }}>
                        Opening stock is valued at cost (quantity × cost per piece) and posted once to Inventory and Opening Balance Equity. Products with zero quantity or zero cost do not create an opening-stock entry.
                      </Alert>
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={6}>
                          <TextField
                            label="Product Name"
                            name="name"
                            fullWidth
                            value={form.name}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <InventoryIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            select
                            label="Category"
                            name="category"
                            fullWidth
                            value={form.category}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <CategoryIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          >
                            {categories.map((cat) => (
                              <MenuItem key={cat} value={cat} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>{cat}</span>
                                {!defaultCategories.includes(cat) && (
                                  <IconButton
                                    size="small"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const updatedCategories = categories.filter(c => c !== cat);
                                      setCategories(updatedCategories);
                                      localStorage.setItem('productCategories', JSON.stringify(updatedCategories));
                                    }}
                                    sx={{ ml: 1, color: 'error.main' }}
                                  >
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                )}
                              </MenuItem>
                            ))}
                            <MenuItem
                              value="add-category"
                              onClick={() => setAddCatOpen(true)}
                            >
                              <strong>+ Add Category</strong>
                            </MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            label="Sub-Category"
                            name="subCategory"
                            fullWidth
                            value={form.subCategory}
                            onChange={handleChange}
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <AccountTreeIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <Autocomplete
                            freeSolo
                            options={brands}
                            inputValue={form.brand || ''}
                            onInputChange={(event, newInputValue) => {
                              setForm({ ...form, brand: newInputValue });
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label="Brand / Company"
                                variant="outlined"
                                InputProps={{
                                  ...params.InputProps,
                                  startAdornment: (
                                    <InputAdornment position="start">
                                      <BrandingWatermarkIcon />
                                    </InputAdornment>
                                  ),
                                }}
                                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            select
                            label="Vendor"
                            name="vendor"
                            fullWidth
                            value={form.vendor}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <StorefrontIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          >
                            {vendors.map((vendor) => (
                              <MenuItem key={vendor._id} value={vendor.companyName || vendor.vendorName}>
                                {vendor.companyName || vendor.vendorName}
                              </MenuItem>
                            ))}
                            <MenuItem value={NEW_VENDOR} sx={{ color: 'primary.main', fontWeight: 600 }}>+ Add new vendor</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            label="Color"
                            name="color"
                            fullWidth
                            value={form.color}
                            onChange={handleChange}
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <ColorLensIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                      </Grid>
                    </CardContent>
                  </Card>
                </Grid>

                <Grid item xs={12}>
                  <Card
                    sx={{
                      mb: 2,
                      borderRadius: 2,
                      boxShadow: darkMode ? '0 2px 8px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.05)',
                      background: darkMode ? 'rgba(40, 40, 40, 0.8)' : 'background.paper'
                    }}
                  >
                    <CardContent sx={{ p: { xs: 2, md: 3 } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <AttachFileIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                        <Typography variant="h6" fontWeight={600} color="text.primary">
                          Pricing & Stock
                        </Typography>
                      </Box>
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Cost Per Piece"
                            name="costPerPiece"
                            type="number"
                            fullWidth
                            value={form.costPerPiece}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">{currencyPrefix().trim()}
                                </InputAdornment>
                              )
                            }}
                            inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Selling Per Piece"
                            name="sellingPerPiece"
                            type="number"
                            fullWidth
                            value={form.sellingPerPiece}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">{currencyPrefix().trim()}
                                </InputAdornment>
                              )
                            }}
                            inputProps={{ min: 0, step: 'any', sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Carton Quantity"
                            name="cartonQuantity"
                            type="number"
                            fullWidth
                            value={form.cartonQuantity}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Pieces Per Carton"
                            name="piecesPerCarton"
                            type="number"
                            fullWidth
                            value={form.piecesPerCarton}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Loose Pieces"
                            name="losePieces"
                            type="number"
                            fullWidth
                            value={form.losePieces}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField
                            label="Warranty (months)"
                            name="warrantyMonths"
                            type="number"
                            fullWidth
                            value={form.warrantyMonths}
                            onChange={handleChange}
                            helperText="Default is 12 months (1 year)"
                            inputProps={{ min: 0, sx: { '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': { display: 'none' }, '&[type=number]': { MozAppearance: 'textfield' } } }}
                            variant="outlined"
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            label="SKU / Barcode"
                            name="SKU"
                            fullWidth
                            value={form.SKU}
                            onChange={handleChange}
                            required
                            variant="outlined"
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <QrCodeIcon />
                                </InputAdornment>
                              )
                            }}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <TextField
                            label="Warehouse Address"
                            name="warehouseAddress"
                            fullWidth
                            value={form.warehouseAddress}
                            onChange={handleChange}
                            variant="outlined"
                            placeholder="Enter warehouse address"
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                          />
                        </Grid>
                      </Grid>
                    </CardContent>
                  </Card>
                </Grid>

                <Grid item xs={12}>
                  <Card
                    sx={{
                      mb: 2,
                      borderRadius: 2,
                      boxShadow: darkMode ? '0 2px 8px rgba(0,0,0,0.3)' : '0 2px 8px rgba(0,0,0,0.05)',
                      background: darkMode ? 'rgba(40, 40, 40, 0.8)' : 'background.paper'
                    }}
                  >
                    <CardContent sx={{ p: { xs: 2, md: 3 } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <AttachFileIcon color={darkMode ? 'secondary' : 'primary'} sx={{ mr: 1 }} />
                        <Typography variant="h6" fontWeight={600} color="text.primary">
                          Product Image
                        </Typography>
                      </Box>
                      <Stack spacing={1} sx={{ width: '100%' }}>
                        <Button
                          variant="outlined"
                          component="label"
                          fullWidth
                          startIcon={<AttachFileIcon />}
                          sx={{ borderRadius: 2, py: 1.5 }}
                        >
                          Select Image
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={handleImageChange}
                          />
                        </Button>
                        {imageFile && (
                          <Button
                            variant="contained"
                            color="primary"
                            onClick={handleImageUpload}
                            disabled={uploading}
                            fullWidth
                            sx={{ borderRadius: 2, py: 1.5 }}
                          >
                            {uploading ? (
                              <CircularProgress size={20} color="inherit" />
                            ) : (
                              'Upload'
                            )}
                          </Button>
                        )}
                        {form.image && (
                          <Typography variant="body2" color="success.main" align="center">
                            Image uploaded!
                          </Typography>
                        )}
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>

                <Grid item xs={12}>
                  <Button
                    type="submit"
                    variant="contained"
                    fullWidth
                    size={isMobile ? 'medium' : 'large'}
                    sx={{
                      py: { xs: 1.5, md: 2 },
                      borderRadius: 2,
                      fontSize: { xs: '1rem', md: '1.1rem' },
                      fontWeight: 600,
                      background: darkMode ? 'linear-gradient(45deg, #90caf9, #64b5f6)' : '#1976D2',
                      boxShadow: darkMode ? '0 4px 15px rgba(144, 202, 249, 0.3)' : '0 4px 15px rgba(102, 126, 234, 0.4)',
                      '&:hover': {
                        background: darkMode ? 'linear-gradient(45deg, #64b5f6, #42a5f5)' : '#1976D2',
                        boxShadow: darkMode ? '0 6px 20px rgba(144, 202, 249, 0.4)' : '0 6px 20px rgba(102, 126, 234, 0.5)',
                        transform: 'translateY(-2px)'
                      },
                      transition: 'all 0.3s ease'
                    }}
                  >
                    Add Product
                  </Button>
                </Grid>
              </Grid>
            </form>
          </Paper>
        </Box>

        <Dialog open={newVendor.open} onClose={() => !newVendor.saving && setNewVendor((current) => ({ ...current, open: false }))} maxWidth="xs" fullWidth>
          <DialogTitle>Add new vendor</DialogTitle>
          <DialogContent>
            {newVendor.error && <Alert severity="error" sx={{ mb: 2 }}>{newVendor.error}</Alert>}
            <TextField label="Vendor / company name" value={newVendor.name} onChange={(e) => setNewVendor((current) => ({ ...current, name: e.target.value }))} fullWidth autoFocus required sx={{ mt: 1, mb: 2 }} />
            <TextField label="Phone (optional)" value={newVendor.phone} onChange={(e) => setNewVendor((current) => ({ ...current, phone: e.target.value }))} fullWidth />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>You can add the address and other details later on the Vendors page.</Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setNewVendor((current) => ({ ...current, open: false }))} disabled={newVendor.saving}>Cancel</Button>
            <Button onClick={saveNewVendor} variant="contained" disabled={newVendor.saving || !newVendor.name.trim()}>{newVendor.saving ? 'Adding…' : 'Add vendor'}</Button>
          </DialogActions>
        </Dialog>

        <Dialog open={addCatOpen} onClose={() => setAddCatOpen(false)}>
          <DialogTitle>Add New Category</DialogTitle>
          <DialogContent>
            <TextField
              label="Category Name"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              fullWidth
              autoFocus
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddCatOpen(false)}>Cancel</Button>
            <Button onClick={handleAddCategory} variant="contained" color="primary">
              Add
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Fade>
  );
};

export default AddProduct;
