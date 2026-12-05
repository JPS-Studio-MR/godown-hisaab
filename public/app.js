(() => {
  const {
    VALID_UNITS,
    BULK_PACK_UNITS,
    isBulkUnit,
    normalizeUnit,
    normalizeCategoriesList,
    smartAlphabetSearch,
    formatStockDisplay,
    roundDisplayQty,
    computePerPcsRate,
    computeBulkAndLooseTotal,
    addItemToState,
    updateItemInState,
    deleteItemFromState,
    recordTransactionInState,
    deleteTransactionFromState,
    editTransactionInState,
    sanitizeImportPayload,
    createDemoData,
    normalizeState,
  } = window.InventoryCore;

  const {
    GOOGLE_SCOPES,
    DriveAuthError,
    fetchGoogleUserProfile,
    findAppDataFile,
    downloadAppDataFile,
    loadOrCreateAppData,
    updateAppDataFile,
    normalizeBusinessProfile,
    hasBusinessDetails,
    mergeBusinessProfiles,
    createSyncQueue,
    withAutoRefresh,
    createDebouncedSync,
  } = window.DriveSync;

  const SESSION_STORAGE_KEY = 'godown_byod_session_v1';
  const USER_PROFILE_KEY = 'gh_user_profile';
  const BIZ_PROFILE_PREFIX = 'godown_profile_';
  const STOCK_CACHE_PREFIX = 'godown_stock_';
  const LEDGER_CACHE_PREFIX = 'godown_ledger_';
  const CUSTOM_CATS_PREFIX = 'godown_custom_cats_';
  const PROFILE_PROMPTED_PREFIX = 'gh_profile_prompted_v1_';
  const ADMIN_EMAIL = 'pawansaini0064@gmail.com';
  const CACHE_PREFIX = 'godown_byod_cache_v1_';
  const PENDING_SYNC_PREFIX = 'godown_pending_sync_v1_';
  const LAST_SYNC_PREFIX = 'godown_last_sync_at_v1_';
  const DEMO_SEEN_KEY = 'godown_demo_seen_v1';

  const DEFAULT_CATEGORIES = [
    'Kirana / Grains',
    'Oil & Ghee',
    'Masala & Spices',
    'Cold Drinks & Beverages',
    'Snacks & Biscuits',
    'Personal & Home Care',
    'General',
  ];

  const CUSTOM_CATEGORIES_KEY = 'gh_custom_categories_v1';

  const I18N = {
    english: {
      navHome: 'Home',
      navStock: 'Stock',
      navLedger: 'Ledger',
      navReport: 'Reports',
      btnStockIn: 'Stock In',
      btnStockOut: 'Stock Out',
      btnNewItem: 'Add Item',
      btnScanBill: 'Scan Bill (AI)',
      subStockIn: 'Purchase / Receive',
      subStockOut: 'Sale / Dispatch',
      subNewItem: 'Register product',
      subScanBill: 'Photo to auto Stock In',
      quickActionsTitle: 'Quick Actions',
      recentActivityTitle: 'Recent Activity',
      pageStockTitle: 'Warehouse Stock',
      pageLedgerTitle: 'Stock Ledger',
      pageReportTitle: 'In vs Out Report',
      kpiTotalStock: 'Total Stock',
      kpiItemsCount: 'items',
      kpiStockValue: 'Stock Value',
      kpiTodaySummary: "Today's Summary",
      kpiLowStock: 'Low Stock',
      periodToday: 'Today',
      period7Days: 'Last 7 Days',
      periodMonth: 'This Month',
      periodAll: 'All Time',
      btnDownloadExcel: 'Download Excel',
      btnPrint: 'Print',
      catSummaryTitle: 'Category-Wise Summary',
      scanBannerTitle: 'Auto Stock In from Bill Photo?',
      scanBannerSub: 'Use AI Bill Scan to add all items at once',
      lblCategory: 'Category',
      scanPageHeading: 'Automatic Stock In from Bill Photo',
      scanPageSub: 'Take a photo or upload a bill image. AI will read all items, quantities, and purchase rates.',
      btnTakePhoto: 'Take Photo (Camera)',
      btnUploadBill: 'Upload Bill Image',
      lblSupplier: 'Supplier / Party Name',
      scanEditHint: 'Review or edit items (New items are created automatically):',
      btnConfirmScanAll: 'Confirm & Add All to Stock',
      menuDemoTitle: 'App Demo & Guide',
      menuDemoSub: 'Learn the app in 5 easy steps',
      menuToolsHeading: 'App Tools & Settings',
      menuBusinessProfile: 'My Business Profile',
      menuBusinessProfileSub: 'Edit shop name, phone & city',
      menuSupport: 'Customer Support',
      menuSupportSub: 'WhatsApp, Email or send help message',
      menuPhoneSync: 'Phone Sync',
      menuPhoneSyncSub: 'Auto-sync across Android & iOS',
      menuLangTitle: 'Language Switch',
      menuInstallTitle: 'Install App',
      menuInstallSub: 'Add app to your home screen',
      menuSampleData: 'Load Sample Inventory Data',
      menuDownloadStock: 'Download Stock Sheet (Excel)',
      menuDownloadStockSub: 'Download your complete stock list',
      menuDownloadLedger: 'Download Full Ledger (Excel)',
      menuDownloadLedgerSub: 'Complete Stock In & Out record',
      menuSaveBackup: 'Save Full Backup File',
      menuSaveBackupSub: 'Keep a safe backup on your phone',
      menuRestoreBackup: 'Restore Backup File',
      menuRestoreBackupSub: 'Load a previously saved backup',
      menuPrintReport: 'Print Report',
      menuClearAll: 'Clear All Data',
      menuLogout: 'Logout',
      menuLogoutSub: 'Sign out from Google account',
      welcomeTitle: 'Welcome to Godown Hisaab! 🎉',
      welcomeBody: 'Take a quick 30-second tour to see how inventory, AI bill scan, and Google Drive auto-sync work.',
      btnSkip: 'Skip',
      btnStartDemo: 'Start 30-Sec Demo',
      btnBack: 'Back',
      btnNext: 'Next →',
      phSearchHome: 'Search items (A-Z)...',
      phSearchStock: 'Search item name, SKU, or location...',
      phSearchLedger: 'Search item, party name, or bill note...',
      phSearchReport: 'Search item or category in report...',
      phSearchTxnItem: 'Search item name (A-Z)...',
      btnViewStock: 'View Stock →',
      btnFullLedger: 'Full Ledger →',
      emptyGodownTitle: 'Warehouse is Empty',
      emptyGodownDesc: 'Add your first item to start tracking Stock In and Stock Out.',
      btnAddFirstItem: '+ Add First Item',
      btnViewDemoData: 'View Sample Data',
      emptyLedgerTitle: 'No Entries Found',
      emptyLedgerDesc: 'Clear filters or add a new Stock In / Stock Out entry.',
      colItemCategory: 'Item & Category',
      colLocation: 'Location',
      colTotalIn: 'Total In',
      colTotalOut: 'Total Out',
      colCurrentStock: 'Current Stock',
      colRateBuySell: 'Rate (Buy / Sell)',
      colStockValue: 'Stock Value',
      colQuickEntry: 'Quick Entry',
      colDate: 'Date',
      colType: 'Type',
      colItem: 'Item',
      colQuantity: 'Quantity',
      colRateTotal: 'Rate & Total',
      colBalance: 'Stock Balance',
      colPartyNote: 'Party / Note',
      colUndo: 'Undo',
      colActions: 'Actions',
      colItemName: 'Item Name',
      colPeriodIn: 'Period In',
      colPeriodOut: 'Period Out',
      colPurchaseAmt: 'Purchase (₹)',
      colSalesAmt: 'Sales (₹)',
      colStatus: 'Status',
      lblEntries: 'Entries',
      lblAmount: 'Amount',
      lblRate: 'Rate',
      lblBuySell: 'Buy / Sell',
      lblSalesWord: 'Sales',
      lblSaleVal: 'Sale Val',
      lblAllOk: 'All OK',
      btnInShort: '+ In',
      btnOutShort: '− Out',
      btnInPill: '+ Stock In',
      btnOutPill: '− Stock Out',
      statusOk: 'Stock OK',
      statusLow: 'Low Stock',
      statusOut: 'Out of Stock',
      noMatchMsg: 'No matching items found. Try changing your search or filter.',
      lblSelectItem: 'Select Item *',
      lblStockPreview: 'Stock Preview:',
      lblItemName: 'Item Name *',
      lblItemUnit: 'Unit *',
      lblOpeningStock: 'Opening Stock',
      lblMinStock: 'Low Stock Alert Limit',
      lblBuyRate: 'Purchase Rate (₹)',
      lblSellRate: 'Selling Rate (₹)',
      lblItemLocation: 'Location / Rack',
      filtersTitle: 'Filters',
      btnClearAll: 'Clear All',
      btnApplyFilters: 'Apply Filters',
      lblShowing: 'Showing:',
      lblAllInOut: 'All (In + Out)',
      lblStockInOnly: 'Stock In Only',
      lblStockOutOnly: 'Stock Out Only',
      lblAllCategories: 'All Categories',
      lblAllItems: 'All Items',
      lblAllStatus: 'All Status',
      lblInStockOnly: 'In Stock',
      lblAllDates: 'All Dates',
      lblToday: 'Today',
      lblYesterday: 'Yesterday',
      lblThisWeek: 'This Week',
      lblThisMonth: 'This Month',
      lblLastMonth: 'Last Month',
      lblCustomRange: 'Custom Range',
      lblNewestFirst: 'Newest First',
      lblOldestFirst: 'Oldest First',
      lblNameAZ: 'Name (A → Z)',
      lblNameZA: 'Name (Z → A)',
      lblStockLowHigh: 'Stock (Low to High)',
      lblStockHighLow: 'Stock (High to Low)',
      lblHighValue: 'Highest Stock Value',
      lblHighSales: 'Highest Sales',
    },
    hinglish: {
      navHome: 'Home',
      navStock: 'Stock',
      navLedger: 'Hisaab',
      navReport: 'Reports',
      btnStockIn: 'Maal Aaya',
      btnStockOut: 'Maal Bika',
      btnNewItem: 'Naya Item',
      btnScanBill: 'Scan Bill (AI)',
      subStockIn: 'Stock In / Kharid',
      subStockOut: 'Stock Out / Bikri',
      subNewItem: 'Godown mein jodein',
      subScanBill: 'Photo se auto Stock In',
      quickActionsTitle: 'Turant Entry Karein',
      recentActivityTitle: 'Haal Ki Entries',
      pageStockTitle: 'Godown Stock',
      pageLedgerTitle: 'Aaya / Bika Hisaab',
      pageReportTitle: 'Kitna Aaya vs Bika Report',
      kpiTotalStock: 'Total Maal',
      kpiItemsCount: 'items',
      kpiStockValue: 'Stock Keemat',
      kpiTodaySummary: 'Aaj Ka Hisaab',
      kpiLowStock: 'Low Stock',
      periodToday: 'Aaj',
      period7Days: '7 Din',
      periodMonth: 'Is Mahine',
      periodAll: 'All Time',
      btnDownloadExcel: 'Download Excel',
      btnPrint: 'Print',
      catSummaryTitle: 'Category-Wise Summary',
      scanBannerTitle: 'Bill Photo se Auto Stock In?',
      scanBannerSub: 'AI Bill Scan se saare items ek saath add karein',
      lblCategory: 'Category',
      scanPageHeading: 'Bill / Parchi Photo se Automatic Stock In',
      scanPageSub: 'Supplier bill ki photo kheenchein ya gallery se select karein. AI sabhi items, quantity aur rate read kar lega.',
      btnTakePhoto: 'Take Photo (Camera)',
      btnUploadBill: 'Upload Bill Image',
      lblSupplier: 'Supplier / Party Name',
      scanEditHint: 'Items check ya edit karein (Naye items auto-create honge):',
      btnConfirmScanAll: 'Confirm & Add All to Stock',
      menuDemoTitle: 'App Demo & Guide',
      menuDemoSub: '5 aasaan steps mein poori app samjhein',
      menuToolsHeading: 'App Tools & Settings',
      menuBusinessProfile: 'My Business Profile',
      menuBusinessProfileSub: 'Shop name, mobile aur city edit karein',
      menuSupport: 'Customer Support',
      menuSupportSub: 'WhatsApp, Email ya help message bhejein',
      menuPhoneSync: 'Phone Sync',
      menuPhoneSyncSub: 'Android & iOS par auto-sync karein',
      menuLangTitle: 'Language Switch',
      menuInstallTitle: 'Install App',
      menuInstallSub: 'Home screen par app install karein',
      menuSampleData: 'Load Sample Godown Data',
      menuDownloadStock: 'Download Stock Sheet (Excel)',
      menuDownloadStockSub: 'Saare stock ki list download karein',
      menuDownloadLedger: 'Download Full Hisaab (Excel)',
      menuDownloadLedgerSub: 'Aaya-Bika ka poora record',
      menuSaveBackup: 'Save Full Backup File',
      menuSaveBackupSub: 'Phone mein safe backup rakhein',
      menuRestoreBackup: 'Restore Backup File',
      menuRestoreBackupSub: 'Purana backup wapas load karein',
      menuPrintReport: 'Print Report',
      menuClearAll: 'Clear All Data',
      menuLogout: 'Logout',
      menuLogoutSub: 'Google account se sign out karein',
      welcomeTitle: 'Welcome to Godown Hisaab! 🎉',
      welcomeBody: 'Sirf 30 second mein dekhein ki aap apna godown stock, AI bill scan, aur Google Drive cloud sync kaise use kar sakte hain.',
      btnSkip: 'Skip',
      btnStartDemo: 'Start 30-Sec Demo',
      btnBack: 'Back',
      btnNext: 'Next →',
      phSearchHome: 'Item khojein (A-Z instant search)...',
      phSearchStock: 'Item naam, SKU ya godown jagah khojein...',
      phSearchLedger: 'Item, Party naam ya bill note khojein...',
      phSearchReport: 'Report mein item ya category khojein...',
      phSearchTxnItem: 'Item naam type karke chunein (A-Z)...',
      btnViewStock: 'Stock Dekhein →',
      btnFullLedger: 'Poora Hisaab →',
      emptyGodownTitle: 'Abhi Godown Khali Hai',
      emptyGodownDesc: 'Apna pehla item add karein aur turant "Maal Aaya" aur "Maal Bika" ka hisaab shuru karein.',
      btnAddFirstItem: '+ Pehla Item Add Karein',
      btnViewDemoData: 'Sample Data Dekhein',
      emptyLedgerTitle: 'Koi Entry Nahi Mili',
      emptyLedgerDesc: 'Filters clear karein ya "+ Maal Aaya" / "− Maal Bika" button se entry darj karein.',
      colItemCategory: 'Item & Category',
      colLocation: 'Godown / Jagah',
      colTotalIn: 'Total Aaya',
      colTotalOut: 'Total Bika',
      colCurrentStock: 'Godown Mein Bacha',
      colRateBuySell: 'Rate (Kharid / Bikri)',
      colStockValue: 'Stock Value',
      colQuickEntry: 'Quick Entry',
      colDate: 'Date',
      colType: 'Type',
      colItem: 'Item',
      colQuantity: 'Quantity',
      colRateTotal: 'Rate & Total',
      colBalance: 'Stock Balance',
      colPartyNote: 'Party / Note',
      colUndo: 'Undo',
      colActions: 'Actions',
      colItemName: 'Item Name',
      colPeriodIn: 'Period Maal Aaya',
      colPeriodOut: 'Period Maal Bika',
      colPurchaseAmt: 'Kharid (₹)',
      colSalesAmt: 'Bikri (₹)',
      colStatus: 'Status',
      lblEntries: 'Entries',
      lblAmount: 'Amount',
      lblRate: 'Rate',
      lblBuySell: 'Kharid / Bikri',
      lblSalesWord: 'Bikri',
      lblSaleVal: 'Bikri',
      lblAllOk: 'Sab OK hai',
      btnInShort: '+ Aaya',
      btnOutShort: '− Bika',
      btnInPill: '+ Maal Aaya',
      btnOutPill: '− Maal Bika',
      statusOk: 'Stock OK',
      statusLow: 'Low Stock',
      statusOut: 'Khatam (0)',
      noMatchMsg: 'Koi matching item nahi mila. Search ya filter badal kar dekhein.',
      lblSelectItem: 'Item Chunein *',
      lblStockPreview: 'Godown Stock Preview:',
      lblItemName: 'Item Ka Naam *',
      lblItemUnit: 'Unit (Maap) *',
      lblOpeningStock: 'Abhi Godown Mein Kitna Hai? (Opening)',
      lblMinStock: 'Low Stock Alert Limit',
      lblBuyRate: 'Kharid Rate (Purchase ₹)',
      lblSellRate: 'Bikri Rate (Selling ₹)',
      lblItemLocation: 'Godown / Rack Jagah',
      filtersTitle: 'Filters',
      btnClearAll: 'Clear All',
      btnApplyFilters: 'Apply Filters',
      lblShowing: 'Showing:',
      lblAllInOut: 'Sabhi (Aaya + Bika)',
      lblStockInOnly: 'Sirf Maal Aaya',
      lblStockOutOnly: 'Sirf Maal Bika',
      lblAllCategories: 'All Categories',
      lblAllItems: 'Sabhi Items',
      lblAllStatus: 'Sabhi Status',
      lblInStockOnly: 'In Stock',
      lblAllDates: 'All Dates',
      lblToday: 'Aaj',
      lblYesterday: 'Kal',
      lblThisWeek: 'Is Hafte',
      lblThisMonth: 'Is Mahine',
      lblLastMonth: 'Pichle Mahine',
      lblCustomRange: 'Custom Dates',
      lblNewestFirst: 'Newest First',
      lblOldestFirst: 'Oldest First',
      lblNameAZ: 'Name (A → Z)',
      lblNameZA: 'Name (Z → A)',
      lblStockLowHigh: 'Stock (Low to High)',
      lblStockHighLow: 'Stock (High to Low)',
      lblHighValue: 'Highest Stock Value',
      lblHighSales: 'Highest Sales',
    },
    hindi: {
      navHome: 'होम',
      navStock: 'स्टॉक',
      navLedger: 'हिसाब',
      navReport: 'रिपोर्ट्स',
      btnStockIn: 'माल आया',
      btnStockOut: 'माल बिका',
      btnNewItem: 'नया आइटम',
      btnScanBill: 'बिल स्कैन (AI)',
      subStockIn: 'स्टॉक इन / खरीद',
      subStockOut: 'स्टॉक आउट / बिक्री',
      subNewItem: 'गोदाम में जोड़ें',
      subScanBill: 'फोटो से ऑटो स्टॉक इन',
      quickActionsTitle: 'तुरंत एंट्री करें',
      recentActivityTitle: 'हाल की एंट्रीज़',
      pageStockTitle: 'गोदाम स्टॉक',
      pageLedgerTitle: 'आया / बिका हिसाब',
      pageReportTitle: 'आया बनाम बिका रिपोर्ट',
      kpiTotalStock: 'कुल माल',
      kpiItemsCount: 'आइटम',
      kpiStockValue: 'स्टॉक कीमत',
      kpiTodaySummary: 'आज का हिसाब',
      kpiLowStock: 'कम स्टॉक',
      periodToday: 'आज',
      period7Days: 'पिछले 7 दिन',
      periodMonth: 'इस महीने',
      periodAll: 'कुल समय',
      btnDownloadExcel: 'एक्सेल डाउनलोड',
      btnPrint: 'प्रिंट',
      catSummaryTitle: 'कैटेगरी-वाइज सारांश',
      scanBannerTitle: 'बिल फोटो से ऑटो स्टॉक इन?',
      scanBannerSub: 'AI बिल स्कैन से सभी आइटम एक साथ जोड़ें',
      lblCategory: 'कैटेगरी',
      scanPageHeading: 'बिल / पर्ची फोटो से ऑटोमैटिक स्टॉक इन',
      scanPageSub: 'सप्लायर बिल की फोटो खींचें या गैलरी से चुनें। AI सभी आइटम, मात्रा और दर पढ़ लेगा।',
      btnTakePhoto: 'फोटो लें (कैमरा)',
      btnUploadBill: 'बिल फोटो अपलोड करें',
      lblSupplier: 'सप्लायर / पार्टी का नाम',
      scanEditHint: 'आइटम जांचें या बदलें (नए आइटम अपने आप बन जाएंगे):',
      btnConfirmScanAll: 'कन्फर्म करें और सभी स्टॉक में जोड़ें',
      menuDemoTitle: 'ऐप डेमो और गाइड',
      menuDemoSub: '5 आसान चरणों में पूरा ऐप समझें',
      menuToolsHeading: 'ऐप टूल्स और सेटिंग्स',
      menuBusinessProfile: 'मेरा बिज़नेस प्रोफाइल',
      menuBusinessProfileSub: 'दुकान का नाम, मोबाइल और शहर बदलें',
      menuSupport: 'ग्राहक सहायता (Support)',
      menuSupportSub: 'WhatsApp, ईमेल या सहायता संदेश भेजें',
      menuPhoneSync: 'फोन सिंक',
      menuPhoneSyncSub: 'Android और iOS पर ऑटो-सिंक करें',
      menuLangTitle: 'भाषा बदलें',
      menuInstallTitle: 'ऐप इंस्टॉल करें',
      menuInstallSub: 'होम स्क्रीन पर ऐप जोड़ें',
      menuSampleData: 'सैंपल गोदाम डेटा लोड करें',
      menuDownloadStock: 'स्टॉक शीट डाउनलोड (Excel)',
      menuDownloadStockSub: 'सारे स्टॉक की सूची डाउनलोड करें',
      menuDownloadLedger: 'पूरा हिसाब डाउनलोड (Excel)',
      menuDownloadLedgerSub: 'आया-बिका का पूरा रिकॉर्ड',
      menuSaveBackup: 'बैकअप फाइल सेव करें',
      menuSaveBackupSub: 'फोन में सुरक्षित बैकअप रखें',
      menuRestoreBackup: 'बैकअप फाइल वापस लोड करें',
      menuRestoreBackupSub: 'पुराना बैकअप वापस लाएं',
      menuPrintReport: 'रिपोर्ट प्रिंट करें',
      menuClearAll: 'सारा डेटा साफ करें',
      menuLogout: 'लॉगआउट',
      menuLogoutSub: 'Google खाते से साइन आउट करें',
      welcomeTitle: 'गोदाम हिसाब में स्वागत है! 🎉',
      welcomeBody: 'सिर्फ 30 सेकंड में जानें कि आप अपना गोदाम स्टॉक, AI बिल स्कैन और Google Drive ऑटो-सिंक कैसे इस्तेमाल कर सकते हैं।',
      btnSkip: 'छोड़ें',
      btnStartDemo: '30-सेकंड डेमो शुरू करें',
      btnBack: 'पीछे',
      btnNext: 'अगला →',
      phSearchHome: 'आइटम खोजें (A-Z)...',
      phSearchStock: 'आइटम नाम, SKU या गोदाम जगह खोजें...',
      phSearchLedger: 'आइटम, पार्टी नाम या बिल नोट खोजें...',
      phSearchReport: 'रिपोर्ट में आइटम या कैटेगरी खोजें...',
      phSearchTxnItem: 'आइटम नाम टाइप करके चुनें (A-Z)...',
      btnViewStock: 'स्टॉक देखें →',
      btnFullLedger: 'पूरा हिसाब →',
      emptyGodownTitle: 'अभी गोदाम खाली है',
      emptyGodownDesc: 'अपना पहला आइटम जोड़ें और तुरंत "माल आया" और "माल बिका" का हिसाब शुरू करें।',
      btnAddFirstItem: '+ पहला आइटम जोड़ें',
      btnViewDemoData: 'सैंपल डेटा देखें',
      emptyLedgerTitle: 'कोई एंट्री नहीं मिली',
      emptyLedgerDesc: 'फ़िल्टर हटाएं या नई स्टॉक एंट्री जोड़ें।',
      colItemCategory: 'आइटम और कैटेगरी',
      colLocation: 'गोदाम / जगह',
      colTotalIn: 'कुल आया',
      colTotalOut: 'कुल बिका',
      colCurrentStock: 'मौजूदा स्टॉक',
      colRateBuySell: 'दर (खरीद / बिक्री)',
      colStockValue: 'स्टॉक कीमत',
      colQuickEntry: 'त्वरित एंट्री',
      colDate: 'तारीख',
      colType: 'प्रकार',
      colItem: 'आइटम',
      colQuantity: 'मात्रा',
      colRateTotal: 'दर और कुल',
      colBalance: 'स्टॉक बैलेंस',
      colPartyNote: 'पार्टी / नोट',
      colUndo: 'वापस लें',
      colActions: 'कार्रवाई',
      colItemName: 'आइटम का नाम',
      colPeriodIn: 'अवधि में आया',
      colPeriodOut: 'अवधि में बिका',
      colPurchaseAmt: 'खरीद (₹)',
      colSalesAmt: 'बिक्री (₹)',
      colStatus: 'स्थिति',
      lblEntries: 'एंट्रीज़',
      lblAmount: 'राशि',
      lblRate: 'दर',
      lblBuySell: 'खरीद / बिक्री',
      lblSalesWord: 'बिक्री',
      lblSaleVal: 'बिक्री मूल्य',
      lblAllOk: 'सब ठीक है',
      btnInShort: '+ आया',
      btnOutShort: '− बिका',
      btnInPill: '+ माल आया',
      btnOutPill: '− माल बिका',
      statusOk: 'स्टॉक ठीक',
      statusLow: 'कम स्टॉक',
      statusOut: 'खत्म (0)',
      noMatchMsg: 'कोई मैचिंग आइटम नहीं मिला। खोज या फ़िल्टर बदलें।',
      lblSelectItem: 'आइटम चुनें *',
      lblStockPreview: 'स्टॉक प्रीव्यू:',
      lblItemName: 'आइटम का नाम *',
      lblItemUnit: 'इकाई (Unit) *',
      lblOpeningStock: 'शुरुआती स्टॉक (Opening)',
      lblMinStock: 'कम स्टॉक अलर्ट सीमा',
      lblBuyRate: 'खरीद दर (₹)',
      lblSellRate: 'बिक्री दर (₹)',
      lblItemLocation: 'गोदाम / रैक स्थान',
      filtersTitle: 'फ़िल्टर',
      btnClearAll: 'सभी साफ करें',
      btnApplyFilters: 'फ़िल्टर लागू करें',
      lblShowing: 'दिख रहा है:',
      lblAllInOut: 'सभी (आया + बिका)',
      lblStockInOnly: 'केवल माल आया',
      lblStockOutOnly: 'केवल माल बिका',
      lblAllCategories: 'सभी कैटेगरी',
      lblAllItems: 'सभी आइटम',
      lblAllStatus: 'सभी स्थिति',
      lblInStockOnly: 'स्टॉक में उपलब्ध',
      lblAllDates: 'सभी तारीखें',
      lblToday: 'आज',
      lblYesterday: 'कल',
      lblThisWeek: 'इस सप्ताह',
      lblThisMonth: 'इस महीने',
      lblLastMonth: 'पिछले महीने',
      lblCustomRange: 'कस्टम तारीख',
      lblNewestFirst: 'सबसे नया पहले',
      lblOldestFirst: 'सबसे पुराना पहले',
      lblNameAZ: 'नाम (A → Z)',
      lblNameZA: 'नाम (Z → A)',
      lblStockLowHigh: 'स्टॉक (कम से ज्यादा)',
      lblStockHighLow: 'स्टॉक (ज्यादा से कम)',
      lblHighValue: 'सबसे ज्यादा स्टॉक कीमत',
      lblHighSales: 'सबसे ज्यादा बिक्री',
    },
    punjabi: {
      navHome: 'ਹੋਮ',
      navStock: 'ਸਟਾਕ',
      navLedger: 'ਹਿਸਾਬ',
      navReport: 'ਰਿਪੋਰਟਾਂ',
      btnStockIn: 'ਮਾਲ ਆਇਆ',
      btnStockOut: 'ਮਾਲ ਵਿਕਿਆ',
      btnNewItem: 'ਨਵਾਂ ਆਈਟਮ',
      btnScanBill: 'ਬਿੱਲ ਸਕੈਨ (AI)',
      subStockIn: 'ਸਟਾਕ ਇਨ / ਖਰੀਦ',
      subStockOut: 'ਸਟਾਕ ਆਊਟ / ਵਿਕਰੀ',
      subNewItem: 'ਗੋਦਾਮ ਵਿੱਚ ਜੋੜੋ',
      subScanBill: 'ਫੋਟੋ ਤੋਂ ਆਟੋ ਸਟਾਕ ਇਨ',
      quickActionsTitle: 'ਤੁਰੰਤ ਐਂਟਰੀ ਕਰੋ',
      recentActivityTitle: 'ਹਾਲ ਦੀਆਂ ਐਂਟਰੀਆਂ',
      pageStockTitle: 'ਗੋਦਾਮ ਸਟਾਕ',
      pageLedgerTitle: 'ਆਇਆ / ਵਿਕਿਆ ਹਿਸਾਬ',
      pageReportTitle: 'ਆਇਆ ਬਨਾਮ ਵਿਕਿਆ ਰਿਪੋਰਟ',
      kpiTotalStock: 'ਕੁੱਲ ਮਾਲ',
      kpiItemsCount: 'ਆਈਟਮ',
      kpiStockValue: 'ਸਟਾਕ ਕੀਮਤ',
      kpiTodaySummary: 'ਅੱਜ ਦਾ ਹਿਸਾਬ',
      kpiLowStock: 'ਘੱਟ ਸਟਾਕ',
      periodToday: 'ਅੱਜ',
      period7Days: 'ਪਿਛਲੇ 7 ਦਿਨ',
      periodMonth: 'ਇਸ ਮਹੀਨੇ',
      periodAll: 'ਕੁੱਲ ਸਮਾਂ',
      btnDownloadExcel: 'ਐਕਸਲ ਡਾਊਨਲੋਡ',
      btnPrint: 'ਪ੍ਰਿੰਟ',
      catSummaryTitle: 'ਕੈਟੇਗਰੀ-ਵਾਈਜ਼ ਸਾਰ',
      scanBannerTitle: 'ਬਿੱਲ ਫੋਟੋ ਤੋਂ ਆਟੋ ਸਟਾਕ ਇਨ?',
      scanBannerSub: 'AI ਬਿੱਲ ਸਕੈਨ ਨਾਲ ਸਾਰੇ ਆਈਟਮ ਇੱਕੋ ਵਾਰ ਜੋੜੋ',
      lblCategory: 'ਕੈਟੇਗਰੀ',
      scanPageHeading: 'ਬਿੱਲ / ਪਰਚੀ ਫੋਟੋ ਤੋਂ ਆਟੋਮੈਟਿਕ ਸਟਾਕ ਇਨ',
      scanPageSub: 'ਸਪਲਾਇਰ ਬਿੱਲ ਦੀ ਫੋਟੋ ਖਿੱਚੋ ਜਾਂ ਗੈਲਰੀ ਤੋਂ ਚੁਣੋ। AI ਸਾਰੇ ਆਈਟਮ, ਮਾਤਰਾ ਅਤੇ ਰੇਟ ਪੜ੍ਹ ਲਵੇਗਾ।',
      btnTakePhoto: 'ਫੋਟੋ ਲਓ (ਕੈਮਰਾ)',
      btnUploadBill: 'ਬਿੱਲ ਫੋਟੋ ਅਪਲੋਡ ਕਰੋ',
      lblSupplier: 'ਸਪਲਾਇਰ / ਪਾਰਟੀ ਦਾ ਨਾਮ',
      scanEditHint: 'ਆਈਟਮ ਜਾਂਚੋ ਜਾਂ ਬਦਲੋ (ਨਵੇਂ ਆਈਟਮ ਆਪਣੇ ਆਪ ਬਣ ਜਾਣਗੇ):',
      btnConfirmScanAll: 'ਕਨਫਰਮ ਕਰੋ ਤੇ ਸਾਰੇ ਸਟਾਕ ਵਿੱਚ ਜੋੜੋ',
      menuDemoTitle: 'ਐਪ ਡੈਮੋ ਅਤੇ ਗਾਈਡ',
      menuDemoSub: '5 ਆਸਾਨ ਕਦਮਾਂ ਵਿੱਚ ਪੂਰੀ ਐਪ ਸਮਝੋ',
      menuToolsHeading: 'ਐਪ ਟੂਲਜ਼ ਅਤੇ ਸੈਟਿੰਗਜ਼',
      menuBusinessProfile: 'ਮੇਰਾ ਬਿਜ਼ਨਸ ਪ੍ਰੋਫਾਈਲ',
      menuBusinessProfileSub: 'ਦੁਕਾਨ ਦਾ ਨਾਮ, ਮੋਬਾਈਲ ਅਤੇ ਸ਼ਹਿਰ ਬਦਲੋ',
      menuSupport: 'ਗ੍ਰਾਹਕ ਸਹਾਇਤਾ (Support)',
      menuSupportSub: 'WhatsApp, ਈਮੇਲ ਜਾਂ ਮਦਦ ਸੁਨੇਹਾ ਭੇਜੋ',
      menuPhoneSync: 'ਫੋਨ ਸਿੰਕ',
      menuPhoneSyncSub: 'Android ਅਤੇ iOS ਉੱਤੇ ਆਟੋ-ਸਿੰਕ ਕਰੋ',
      menuLangTitle: 'ਭਾਸ਼ਾ (Language)',
      menuInstallTitle: 'ਐਪ ਇੰਸਟਾਲ ਕਰੋ',
      menuInstallSub: 'ਹੋਮ ਸਕ੍ਰੀਨ ਉੱਤੇ ਐਪ ਜੋੜੋ',
      menuSampleData: 'ਸੈਂਪਲ ਗੋਦਾਮ ਡੇਟਾ ਲੋਡ ਕਰੋ',
      menuDownloadStock: 'ਸਟਾਕ ਸ਼ੀਟ ਡਾਊਨਲੋਡ (Excel)',
      menuDownloadStockSub: 'ਸਾਰੇ ਸਟਾਕ ਦੀ ਸੂਚੀ ਡਾਊਨਲੋਡ ਕਰੋ',
      menuDownloadLedger: 'ਪੂਰਾ ਹਿਸਾਬ ਡਾਊਨਲੋਡ (Excel)',
      menuDownloadLedgerSub: 'ਆਇਆ-ਵਿਕਿਆ ਦਾ ਪੂਰਾ ਰਿਕਾਰਡ',
      menuSaveBackup: 'ਬੈਕਅੱਪ ਫਾਈਲ ਸੇਵ ਕਰੋ',
      menuSaveBackupSub: 'ਫੋਨ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਬੈਕਅੱਪ ਰੱਖੋ',
      menuRestoreBackup: 'ਬੈਕਅੱਪ ਫਾਈਲ ਵਾਪਸ ਲੋਡ ਕਰੋ',
      menuRestoreBackupSub: 'ਪੁਰਾਣਾ ਬੈਕਅੱਪ ਵਾਪਸ ਲਿਆਓ',
      menuPrintReport: 'ਰਿਪੋਰਟ ਪ੍ਰਿੰਟ ਕਰੋ',
      menuClearAll: 'ਸਾਰਾ ਡੇਟਾ ਸਾਫ਼ ਕਰੋ',
      menuLogout: 'ਲੌਗਆਊਟ',
      menuLogoutSub: 'Google ਖਾਤੇ ਤੋਂ ਸਾਈਨ ਆਊਟ ਕਰੋ',
      welcomeTitle: 'ਗੋਦਾਮ ਹਿਸਾਬ ਵਿੱਚ ਸੁਆਗਤ ਹੈ! 🎉',
      welcomeBody: 'ਸਿਰਫ਼ 30 ਸਕਿੰਟਾਂ ਵਿੱਚ ਜਾਣੋ ਕਿ ਤੁਸੀਂ ਗੋਦਾਮ ਸਟਾਕ, AI ਬਿੱਲ ਸਕੈਨ ਅਤੇ Google Drive ਆਟੋ-ਸਿੰਕ ਕਿਵੇਂ ਵਰਤ ਸਕਦੇ ਹੋ।',
      btnSkip: 'ਛੱਡੋ',
      btnStartDemo: '30-ਸਕਿੰਟ ਡੈਮੋ ਸ਼ੁਰੂ ਕਰੋ',
      btnBack: 'ਪਿੱਛੇ',
      btnNext: 'ਅਗਲਾ →',
      phSearchHome: 'ਆਈਟਮ ਲੱਭੋ (A-Z)...',
      phSearchStock: 'ਆਈਟਮ ਨਾਮ, SKU ਜਾਂ ਗੋਦਾਮ ਥਾਂ ਲੱਭੋ...',
      phSearchLedger: 'ਆਈਟਮ, ਪਾਰਟੀ ਨਾਮ ਜਾਂ ਬਿੱਲ ਨੋਟ ਲੱਭੋ...',
      phSearchReport: 'ਰਿਪੋਰਟ ਵਿੱਚ ਆਈਟਮ ਜਾਂ ਕੈਟੇਗਰੀ ਲੱਭੋ...',
      phSearchTxnItem: 'ਆਈਟਮ ਨਾਮ ਟਾਈਪ ਕਰਕੇ ਚੁਣੋ (A-Z)...',
      btnViewStock: 'ਸਟਾਕ ਦੇਖੋ →',
      btnFullLedger: 'ਪੂਰਾ ਹਿਸਾਬ →',
      emptyGodownTitle: 'ਗੋਦਾਮ ਖਾਲੀ ਹੈ',
      emptyGodownDesc: 'ਆਪਣਾ ਪਹਿਲਾ ਆਈਟਮ ਜੋੜੋ ਤੇ ਸਟਾਕ ਇਨ/ਆਊਟ ਦਾ ਹਿਸਾਬ ਸ਼ੁਰੂ ਕਰੋ।',
      btnAddFirstItem: '+ ਪਹਿਲਾ ਆਈਟਮ ਜੋੜੋ',
      btnViewDemoData: 'ਸੈਂਪਲ ਡੇਟਾ ਦੇਖੋ',
      emptyLedgerTitle: 'ਕੋਈ ਐਂਟਰੀ ਨਹੀਂ ਮਿਲੀ',
      emptyLedgerDesc: 'ਫਿਲਟਰ ਹਟਾਓ ਜਾਂ ਨਵੀਂ ਐਂਟਰੀ ਦਰਜ ਕਰੋ।',
      colItemCategory: 'ਆਈਟਮ ਤੇ ਕੈਟੇਗਰੀ',
      colLocation: 'ਗੋਦਾਮ / ਥਾਂ',
      colTotalIn: 'ਕੁੱਲ ਆਇਆ',
      colTotalOut: 'ਕੁੱਲ ਵਿਕਿਆ',
      colCurrentStock: 'ਮੌਜੂਦਾ ਸਟਾਕ',
      colRateBuySell: 'ਰੇਟ (ਖਰੀਦ / ਵਿਕਰੀ)',
      colStockValue: 'ਸਟਾਕ ਕੀਮਤ',
      colQuickEntry: 'ਤੁਰੰਤ ਐਂਟਰੀ',
      colDate: 'ਤਾਰੀਖ',
      colType: 'ਕਿਸਮ',
      colItem: 'ਆਈਟਮ',
      colQuantity: 'ਮਾਤਰਾ',
      colRateTotal: 'ਰੇਟ ਤੇ ਕੁੱਲ',
      colBalance: 'ਸਟਾਕ ਬੈਲੇਂਸ',
      colPartyNote: 'ਪਾਰਟੀ / ਨੋਟ',
      colUndo: 'ਵਾਪਸ ਲਓ',
      colActions: 'ਕਾਰਵਾਈ',
      colItemName: 'ਆਈਟਮ ਨਾਮ',
      colPeriodIn: 'ਮਿਆਦ ਵਿੱਚ ਆਇਆ',
      colPeriodOut: 'ਮਿਆਦ ਵਿੱਚ ਵਿਕਿਆ',
      colPurchaseAmt: 'ਖਰੀਦ (₹)',
      colSalesAmt: 'ਵਿਕਰੀ (₹)',
      colStatus: 'ਸਥਿਤੀ',
      lblEntries: 'ਐਂਟਰੀਆਂ',
      lblAmount: 'ਰਕਮ',
      lblRate: 'ਰੇਟ',
      lblBuySell: 'ਖਰੀਦ / ਵਿਕਰੀ',
      lblSalesWord: 'ਵਿਕਰੀ',
      lblSaleVal: 'ਵਿਕਰੀ ਮੁੱਲ',
      lblAllOk: 'ਸਭ ਠੀਕ ਹੈ',
      btnInShort: '+ ਆਇਆ',
      btnOutShort: '− ਵਿਕਿਆ',
      btnInPill: '+ ਮਾਲ ਆਇਆ',
      btnOutPill: '− ਮਾਲ ਵਿਕਿਆ',
      statusOk: 'ਸਟਾਕ ਠੀਕ',
      statusLow: 'ਘੱਟ ਸਟਾਕ',
      statusOut: 'ਖਤਮ (0)',
      noMatchMsg: 'ਕੋਈ ਮਿਲਦਾ ਆਈਟਮ ਨਹੀਂ ਮਿਲਿਆ। ਖੋਜ ਜਾਂ ਫਿਲਟਰ ਬਦਲੋ।',
      lblSelectItem: 'ਆਈਟਮ ਚੁਣੋ *',
      lblStockPreview: 'ਸਟਾਕ ਪ੍ਰੀਵਿਊ:',
      lblItemName: 'ਆਈਟਮ ਦਾ ਨਾਮ *',
      lblItemUnit: 'ਯੂਨਿਟ *',
      lblOpeningStock: 'ਸ਼ੁਰੂਆਤੀ ਸਟਾਕ (Opening)',
      lblMinStock: 'ਘੱਟ ਸਟਾਕ ਅਲਰਟ ਸੀਮਾ',
      lblBuyRate: 'ਖਰੀਦ ਰੇਟ (₹)',
      lblSellRate: 'ਵਿਕਰੀ ਰੇਟ (₹)',
      lblItemLocation: 'ਗੋਦਾਮ / ਰੈਕ ਥਾਂ',
      filtersTitle: 'ਫਿਲਟਰ',
      btnClearAll: 'ਸਭ ਸਾਫ਼ ਕਰੋ',
      btnApplyFilters: 'ਫਿਲਟਰ ਲਾਗੂ ਕਰੋ',
      lblShowing: 'ਦਿਖ ਰਿਹਾ ਹੈ:',
      lblAllInOut: 'ਸਭ (ਆਇਆ + ਵਿਕਿਆ)',
      lblStockInOnly: 'ਸਿਰਫ਼ ਮਾਲ ਆਇਆ',
      lblStockOutOnly: 'ਸਿਰਫ਼ ਮਾਲ ਵਿਕਿਆ',
      lblAllCategories: 'ਸਭ ਕੈਟੇਗਰੀਆਂ',
      lblAllItems: 'ਸਭ ਆਈਟਮ',
      lblAllStatus: 'ਸਭ ਸਥਿਤੀ',
      lblInStockOnly: 'ਸਟਾਕ ਵਿੱਚ ਉਪਲਬਧ',
      lblAllDates: 'ਸਭ ਤਾਰੀਖਾਂ',
      lblToday: 'ਅੱਜ',
      lblYesterday: 'ਕੱਲ੍ਹ',
      lblThisWeek: 'ਇਸ ਹਫ਼ਤੇ',
      lblThisMonth: 'ਇਸ ਮਹੀਨੇ',
      lblLastMonth: 'ਪਿਛਲੇ ਮਹੀਨੇ',
      lblCustomRange: 'ਕਸਟਮ ਤਾਰੀਖ',
      lblNewestFirst: 'ਸਭ ਤੋਂ ਨਵਾਂ ਪਹਿਲਾਂ',
      lblOldestFirst: 'ਸਭ ਤੋਂ ਪੁਰਾਣਾ ਪਹਿਲਾਂ',
      lblNameAZ: 'ਨਾਮ (A → Z)',
      lblNameZA: 'ਨਾਮ (Z → A)',
      lblStockLowHigh: 'ਸਟਾਕ (ਘੱਟ ਤੋਂ ਵੱਧ)',
      lblStockHighLow: 'ਸਟਾਕ (ਵੱਧ ਤੋਂ ਘੱਟ)',
      lblHighValue: 'ਸਭ ਤੋਂ ਵੱਧ ਸਟਾਕ ਕੀਮਤ',
      lblHighSales: 'ਸਭ ਤੋਂ ਵੱਧ ਵਿਕਰੀ',
    },
  };

  function t(key) {
    const dict = I18N[currentLang] || I18N.hinglish;
    return dict[key] || I18N.english[key] || key;
  }

  const DEMO_STEPS = [
    {
      icon: '📦',
      title: {
        english: '1. Add Item',
        hinglish: '1. Add Item (Naya Maal Jodein)',
        hindi: '1. आइटम जोड़ें (Add Item)',
        punjabi: '1. ਆਈਟਮ ਜੋੜੋ (Add Item)',
      },
      desc: {
        english: 'Tap "+ Add Item" to enter your product name, unit (Kg/Pcs/Box), category, opening stock, and purchase/selling rates.',
        hinglish: '"+ Naya Item" dabakar product naam, unit (Kg/Pcs/Box), category, opening stock aur kharid/bikri rate add karein.',
        hindi: '"+ नया आइटम" दबाकर प्रोडक्ट का नाम, यूनिट (Kg/Pcs/Box), कैटेगरी, शुरुआती स्टॉक और खरीद/बिक्री दर जोड़ें।',
        punjabi: '"+ ਨਵਾਂ ਆਈਟਮ" ਦਬਾ ਕੇ ਪ੍ਰੋਡਕਟ ਦਾ ਨਾਮ, ਯੂਨਿਟ (Kg/Pcs/Box), ਕੈਟੇਗਰੀ, ਸ਼ੁਰੂਆਤੀ ਸਟਾਕ ਅਤੇ ਖਰੀਦ/ਵਿਕਰੀ ਰੇਟ ਜੋੜੋ।',
      },
    },
    {
      icon: '📷',
      title: {
        english: '2. Stock In & AI Bill Scan',
        hinglish: '2. Stock In & AI Bill Scan',
        hindi: '2. स्टॉक इन और AI बिल स्कैन',
        punjabi: '2. ਸਟਾਕ ਇਨ ਅਤੇ AI ਬਿੱਲ ਸਕੈਨ',
      },
      desc: {
        english: 'Record incoming stock manually or tap "Scan Bill (AI)" to snap a photo of a supplier bill — AI reads all items into Stock In automatically.',
        hinglish: 'Naya maal aane par manual entry karein ya "Scan Bill (AI)" se supplier bill ki photo lein — AI sabhi items auto-read karke Stock In kar dega.',
        hindi: 'नया माल आने पर मैन्युअल एंट्री करें या "बिल स्कैन (AI)" से बिल की फोटो लें — AI सभी आइटम पढ़कर अपने आप स्टॉक में जोड़ देगा।',
        punjabi: 'ਨਵਾਂ ਮਾਲ ਆਉਣ ਤੇ ਹੱਥੀਂ ਐਂਟਰੀ ਕਰੋ ਜਾਂ "ਬਿੱਲ ਸਕੈਨ (AI)" ਨਾਲ ਬਿੱਲ ਦੀ ਫੋਟੋ ਲਓ — AI ਸਾਰੇ ਆਈਟਮ ਪੜ੍ਹ ਕੇ ਸਟਾਕ ਵਿੱਚ ਜੋੜ ਦੇਵੇਗਾ।',
      },
    },
    {
      icon: '🚚',
      title: {
        english: '3. Stock Out (Sales / Dispatch)',
        hinglish: '3. Stock Out (Maal Bika / Dispatch)',
        hindi: '3. स्टॉक आउट (माल बिका)',
        punjabi: '3. ਸਟਾਕ ਆਊਟ (ਮਾਲ ਵਿਕਿਆ)',
      },
      desc: {
        english: 'Tap "− Stock Out" whenever goods are sold or dispatched. Godown balance updates live with built-in oversell protection.',
        hinglish: 'Maal bikne ya dispatch hone par "− Maal Bika" dabayein. Godown stock balance live update hota hai aur kam stock hone par alert milta hai.',
        hindi: 'माल बिकने पर "− माल बिका" दबाएं। गोदाम का बैलेंस तुरंत अपडेट होता है और स्टॉक खत्म होने से पहले अलर्ट मिलता है।',
        punjabi: 'ਮਾਲ ਵਿਕਣ ਤੇ "− ਮਾਲ ਵਿਕਿਆ" ਦਬਾਓ। ਗੋਦਾਮ ਦਾ ਬੈਲੇਂਸ ਤੁਰੰਤ ਅਪਡੇਟ ਹੁੰਦਾ ਹੈ ਅਤੇ ਘੱਟ ਸਟਾਕ ਹੋਣ ਤੇ ਅਲਰਟ ਮਿਲਦਾ ਹੈ।',
      },
    },
    {
      icon: '📊',
      title: {
        english: '4. Reports & Excel Export',
        hinglish: '4. Reports & Excel Export',
        hindi: '4. रिपोर्ट्स और एक्सेल एक्सपोर्ट',
        punjabi: '4. ਰਿਪੋਰਟਾਂ ਅਤੇ ਐਕਸਲ ਐਕਸਪੋਰਟ',
      },
      desc: {
        english: 'Open the Reports tab to inspect Category-Wise Summary, filter by category, and download grouped or single-category Excel sheets.',
        hinglish: 'Reports tab mein Category-Wise Summary dekhein, category filter lagayein, aur grouped ya single category Excel sheet download karein.',
        hindi: 'रिपोर्ट्स टैब में कैटेगरी-वाइज सारांश देखें, कैटेगरी फ़िल्टर लगाएं और ग्रुप या सिंगल कैटेगरी एक्सेल रिपोर्ट डाउनलोड करें।',
        punjabi: 'ਰਿਪੋਰਟਾਂ ਟੈਬ ਵਿੱਚ ਕੈਟੇਗਰੀ-ਵਾਈਜ਼ ਸਾਰ ਦੇਖੋ, ਕੈਟੇਗਰੀ ਫਿਲਟਰ ਲਗਾਓ ਅਤੇ ਐਕਸਲ ਸ਼ੀਟ ਡਾਊਨਲੋਡ ਕਰੋ।',
      },
    },
    {
      icon: '☁️',
      title: {
        english: '5. Auto Cloud Sync',
        hinglish: '5. Auto Cloud Sync (Google Drive)',
        hindi: '5. ऑटो क्लाउड सिंक (Google Drive)',
        punjabi: '5. ਆਟੋ ਕਲਾਊਡ ਸਿੰਕ (Google Drive)',
      },
      desc: {
        english: 'Every change auto-syncs silently to your private Google Drive in 2 seconds. Even offline changes sync automatically once internet returns!',
        hinglish: 'Har entry ke 2 second baad data silently aapke Google Drive par auto-sync ho jata hai. Offline changes bhi internet aate hi sync ho jate hain!',
        hindi: 'हर एंट्री के 2 सेकंड बाद डेटा चुपचाप आपके Google Drive में सेव हो जाता है। इंटरनेट आने पर ऑफलाइन बदलाव भी अपने आप सिंक हो जाते हैं!',
        punjabi: 'ਹਰ ਐਂਟਰੀ ਦੇ 2 ਸਕਿੰਟ ਬਾਅਦ ਡੇਟਾ ਚੁੱਪਚਾਪ ਤੁਹਾਡੇ Google Drive ਵਿੱਚ ਸੇਵ ਹੋ ਜਾਂਦਾ ਹੈ। ਇੰਟਰਨੈੱਟ ਆਉਣ ਤੇ ਆਫਲਾਈਨ ਬਦਲਾਅ ਵੀ ਸਿੰਕ ਹੋ ਜਾਂਦੇ ਹਨ!',
      },
    },
  ];

  let state = { items: [], transactions: [], updatedAt: '' };
  let googleClientId = '';
  let offlineAuthEnabled = false;
  let aiScanEnabled = false;
  let hasRefreshToken = false;
  let tokenClient = null;
  let accessToken = '';
  let tokenExpiresAt = 0;
  let refreshPromise = null;
  let currentUser = null;
  let driveFileId = '';
  let driveModifiedTime = '';
  let lastSyncAt = 0;
  let deferredInstallPrompt = null;
  let currentLang = ['english', 'hinglish', 'hindi', 'punjabi'].includes(localStorage.getItem('godown_lang'))
    ? localStorage.getItem('godown_lang')
    : 'hinglish';
  let activePage = 'home';
  let txnModalType = 'IN';
  let confirmCallback = null;
  let pollTimer = null;
  let demoStepIdx = 0;
  let scanDraftRows = [];
  let scanPrintedGrandTotal = 0;
  let activeFilterTarget = 'stock';
  let draftFilters = {};

  const stockFilters = {
    category: 'ALL',
    status: 'ALL',
    sort: 'nameAsc',
  };

  const ledgerFilters = {
    type: 'ALL',
    category: 'ALL',
    itemId: 'ALL',
    datePreset: 'all',
    fromDate: '',
    toDate: '',
    sort: 'newest',
  };

  const reportFilters = {
    datePreset: 'today',
    fromDate: '',
    toDate: '',
    category: 'ALL',
    type: 'ALL',
    sort: 'nameAsc',
  };

  let currentSyncMode = 'synced';
  let currentSyncError = '';

  const SEEN_NOTICES_KEY = 'godown_seen_notices_v1';
  const PROMO_DISMISSED_KEY = 'godown_promo_dismissed_v1';
  const DEFAULT_NOTICES_CONFIG = {
    notifications: [
      {
        id: 'welcome-godown-v2',
        title: 'Godown Hisaab Upgrades Live! 🎉',
        message:
          'Ab Google Drive Auto-Sync, AI Bill Scan, 3-Language Switch aur Category Reports ready hain. Naye business apps ke liye JPS Studio zaroor dekhein!',
        date: '2026-12-04',
        actionLabel: 'Explore JPS Studio',
        actionUrl: 'https://github.com/JPS-Studio-MR/jps-studio',
      },
    ],
    carouselAds: [
      {
        id: 'promo-jps-studio',
        badge: 'JPS Studio Portal',
        title: 'Explore More Apps on JPS Studio',
        description:
          'Apni dukaan aur godown ke liye fast, ad-free aur cloud-synced business tools seedhe JPS Studio par launch karein.',
        gradient: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #0284c7 100%)',
        ctaText: 'Explore Now ↗',
        ctaUrl: 'https://github.com/JPS-Studio-MR/jps-studio',
      },
      {
        id: 'promo-business-offer',
        badge: 'Special Offer',
        title: 'Custom Business Setup & Support',
        description:
          'Apne wholesale vyapar ke liye custom reports, multi-godown setup ya AI billing help chahiye? Abhi message karein.',
        gradient: 'linear-gradient(135deg, #064e3b 0%, #047857 55%, #0d9488 100%)',
        ctaText: 'WhatsApp Karein ↗',
        ctaUrl:
          'https://wa.me/?text=Namaste%20JPS%20Studio!%20Mujhe%20Godown%20Hisaab%20ke%20baare%20mein%20jaankari%20chahiye.',
      },
    ],
  };

  let remoteNotifications = DEFAULT_NOTICES_CONFIG.notifications;
  let carouselSlides = DEFAULT_NOTICES_CONFIG.carouselAds;
  let supportWhatsapp = '91XXXXXXXXXX';
  let supportEmail = 'pawansaini0064@gmail.com';
  let adminCustomersData = [];
  let adminTicketsData = [];
  let carouselIndex = 0;
  let carouselTimer = null;
  let touchStartX = 0;
  let touchEndX = 0;

  const $ = (id) => document.getElementById(id);

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }

  function fmtNum(val) {
    const num = Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;
    return num.toLocaleString('en-IN');
  }

  function fmtMoney(val) {
    const num = Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function fmtSyncTime(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, isError = false) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' error' : ''}`;
    el.textContent = message;
    $('toastContainer').appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  // --- Local Cache, Pending Queue & Session ---

  function userEmailKey(userOrEmail) {
    const raw = typeof userOrEmail === 'string' ? userOrEmail : userOrEmail?.email || userOrEmail?.sub || '';
    return String(raw).trim().toLowerCase();
  }

  function cacheKeyForUser(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${CACHE_PREFIX}${uid}`;
  }

  function stockStorageKey(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${STOCK_CACHE_PREFIX}${uid}`;
  }

  function ledgerStorageKey(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${LEDGER_CACHE_PREFIX}${uid}`;
  }

  function customCatsStorageKey(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${CUSTOM_CATS_PREFIX}${uid}`;
  }

  function lastSyncStorageKey(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${LAST_SYNC_PREFIX}${uid}`;
  }

  function pendingKeyForUser(user) {
    const uid = userEmailKey(user) || 'anon';
    return `${PENDING_SYNC_PREFIX}${uid}`;
  }

  function markPendingSync(flag) {
    if (!currentUser) return;
    try {
      if (flag) localStorage.setItem(pendingKeyForUser(currentUser), '1');
      else localStorage.removeItem(pendingKeyForUser(currentUser));
    } catch {}
  }

  function hasPendingSync() {
    if (!currentUser) return false;
    try {
      return localStorage.getItem(pendingKeyForUser(currentUser)) === '1';
    } catch {
      return false;
    }
  }

  function bizProfileStorageKey(email) {
    const clean = userEmailKey(email);
    return clean ? `${BIZ_PROFILE_PREFIX}${clean}` : '';
  }

  function loadStoredBusinessProfile(email) {
    try {
      const key = bizProfileStorageKey(email);
      if (!key) return null;
      const raw = localStorage.getItem(key);
      return raw ? normalizeBusinessProfile(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  function saveStoredBusinessProfile(bp) {
    const normalized = normalizeBusinessProfile(bp);
    if (!normalized || !normalized.email) return;
    try {
      const key = bizProfileStorageKey(normalized.email);
      if (key) {
        localStorage.setItem(key, JSON.stringify(normalized));
      }
    } catch {}
  }

  function saveLocalCache(user, nextState) {
    if (!user || !userEmailKey(user)) return;
    try {
      const payload = buildDriveSnapshot(nextState);
      localStorage.setItem(cacheKeyForUser(user), JSON.stringify(payload));
      localStorage.setItem(stockStorageKey(user), JSON.stringify(payload.items || []));
      localStorage.setItem(ledgerStorageKey(user), JSON.stringify(payload.transactions || []));
    } catch {}
  }

  function readLocalCache(user) {
    if (!user || !userEmailKey(user)) return null;
    try {
      const raw = localStorage.getItem(cacheKeyForUser(user));
      if (raw) {
        const parsed = JSON.parse(raw);
        const normalized = normalizeState(parsed);
        const bp = normalizeBusinessProfile(parsed?.businessProfile);
        if (bp && (!bp.email || userEmailKey(bp.email) === userEmailKey(user))) {
          normalized.businessProfile = bp;
        }
        return normalized;
      }
      const rawStock = localStorage.getItem(stockStorageKey(user));
      const rawLedger = localStorage.getItem(ledgerStorageKey(user));
      if (rawStock || rawLedger) {
        return normalizeState({
          items: rawStock ? JSON.parse(rawStock) : [],
          transactions: rawLedger ? JSON.parse(rawLedger) : [],
        });
      }
      return null;
    } catch {
      return null;
    }
  }

  function detectDeviceType() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return 'iOS';
    if (/Android/i.test(ua)) return 'Android';
    return 'Web';
  }

  function loadUserProfile() {
    try {
      const raw = localStorage.getItem(USER_PROFILE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function extractCurrentBusinessProfile(user = currentUser) {
    const email = user?.email || '';
    if (!email) return null;
    const storedBp = loadStoredBusinessProfile(email);
    const userBp = normalizeBusinessProfile({
      ownerName: user?.name || '',
      email,
      shopName: user?.shopName || '',
      phone: user?.phone || '',
      address: user?.address || '',
      city: user?.city || '',
      businessType: user?.businessType || '',
      updatedAt: user?.profileUpdatedAt || user?.updatedAt || '',
    });
    const rawStateBp = normalizeBusinessProfile(state?.businessProfile);
    const stateBp =
      rawStateBp && (!rawStateBp.email || userEmailKey(rawStateBp.email) === userEmailKey(email))
        ? rawStateBp
        : null;
    return mergeBusinessProfiles(mergeBusinessProfiles(userBp, stateBp), storedBp);
  }

  function loadSavedCustomCategories() {
    if (!currentUser || !userEmailKey(currentUser)) {
      return normalizeCategoriesList(state?.customCategories);
    }
    try {
      const raw = localStorage.getItem(customCatsStorageKey(currentUser));
      const localList = raw ? JSON.parse(raw) : [];
      return normalizeCategoriesList([
        ...(Array.isArray(localList) ? localList : []),
        ...(Array.isArray(state?.customCategories) ? state.customCategories : []),
        ...(Array.isArray(currentUser?.customCategories) ? currentUser.customCategories : []),
      ]);
    } catch {
      return normalizeCategoriesList(state?.customCategories);
    }
  }

  function persistCustomCategoriesList(list) {
    const merged = normalizeCategoriesList(list);
    if (currentUser && userEmailKey(currentUser)) {
      try {
        localStorage.setItem(customCatsStorageKey(currentUser), JSON.stringify(merged));
      } catch {}
    }
    state = { ...normalizeState(state), customCategories: merged };
    if (currentUser) {
      currentUser = { ...currentUser, customCategories: merged };
    }
    return merged;
  }

  function saveCustomCategory(catName, syncNow = true) {
    const clean = String(catName || '').trim();
    if (!clean || clean === '__custom__') return;
    const isDefault = DEFAULT_CATEGORIES.some((d) => d.toLowerCase() === clean.toLowerCase());
    if (isDefault) return;
    const merged = persistCustomCategoriesList([...loadSavedCustomCategories(), clean]);
    if (syncNow && currentUser) {
      saveSession();
      saveLocalCache(currentUser, state);
      syncCustomerToBackend({ ...currentUser, customCategories: merged });
    }
  }

  function getAllCategories() {
    const itemCats = (state?.items || []).map((it) => it.category || 'General');
    const custom = loadSavedCustomCategories();
    const combined = normalizeCategoriesList([...DEFAULT_CATEGORIES, ...custom, ...itemCats]);
    return combined.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }

  function buildDriveSnapshot(nextState = state) {
    const normalized = normalizeState(nextState);
    const bp = extractCurrentBusinessProfile(currentUser);
    if (bp) {
      normalized.businessProfile = bp;
    }
    normalized.customCategories = normalizeCategoriesList([
      ...loadSavedCustomCategories(),
      ...(normalized.customCategories || []),
    ]);
    return normalized;
  }

  function mergeUserProfile(base, existing, options = {}) {
    const baseEmail = userEmailKey(base?.email);
    const existingEmail = userEmailKey(existing?.email);
    const sameAccount = !baseEmail || !existingEmail || baseEmail === existingEmail;
    const prev = sameAccount ? existing || {} : {};
    const email = String(base?.email || prev.email || '').trim();
    const storedBp = options.skipStorage || !email ? null : loadStoredBusinessProfile(email);
    const pickNonEmpty = (...vals) => {
      for (const v of vals) {
        const s = String(v ?? '').trim();
        if (s) return s;
      }
      return '';
    };

    const baseBp = normalizeBusinessProfile(base);
    const prevBp = normalizeBusinessProfile(prev);
    const mergedBp = mergeBusinessProfiles(mergeBusinessProfiles(prevBp, storedBp), baseBp);

    return {
      sub: pickNonEmpty(base?.sub, prev.sub),
      name: pickNonEmpty(mergedBp?.ownerName, base?.name, prev.name) || 'User',
      email,
      picture: pickNonEmpty(base?.picture, base?.photo, prev.picture, prev.photo),
      shopName: mergedBp?.shopName || '',
      phone: mergedBp?.phone || '',
      address: mergedBp?.address || '',
      city: mergedBp?.city || '',
      businessType: mergedBp?.businessType || 'Wholesaler',
      status: base?.status || prev.status || 'active',
      profileUpdatedAt: mergedBp?.updatedAt || base?.profileUpdatedAt || prev.profileUpdatedAt || '',
    };
  }

  function saveUserProfile(profile) {
    if (!profile || !profile.email) return;
    try {
      localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
      if (hasBusinessDetails(profile) || profile.profileUpdatedAt) {
        saveStoredBusinessProfile(profile);
      }
    } catch {}
  }

  function saveSession() {
    if (!currentUser) return;
    currentUser = mergeUserProfile(currentUser);
    saveUserProfile(currentUser);
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          isLoggedIn: true,
          userProfile: currentUser,
          user: currentUser,
          accessToken: accessToken || '',
          expiresAt: Number(tokenExpiresAt || 0),
          driveFileId: driveFileId || '',
          driveModifiedTime: driveModifiedTime || '',
        })
      );
    } catch {}
  }

  function loadStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearStoredSession() {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(USER_PROFILE_KEY);
      localStorage.removeItem('gh_active_user');
      localStorage.removeItem('gh_google_token');
      localStorage.removeItem('gh_business_profile_v1_default');
      localStorage.removeItem('godown_profile_default');
      localStorage.removeItem('gh_custom_categories_v1');
    } catch {}
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(USER_PROFILE_KEY);
      sessionStorage.removeItem('gh_active_user');
      sessionStorage.removeItem('gh_google_token');
    } catch {}
  }

  function showAccountDisabledGate(email) {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    debouncedAutoSync.cancel();
    closeMoreSheet();
    closeAccountSheet();
    closeFullPage('txnPage');
    closeFullPage('itemPage');
    closeFullPage('scanBillPage');
    $('appShell').classList.add('hidden');
    $('authGate').classList.add('hidden');
    $('disabledEmailText').textContent = email ? `Account: ${email}` : '';
    $('accountDisabledGate').classList.remove('hidden');
  }

  function hideAccountDisabledGate() {
    $('accountDisabledGate').classList.add('hidden');
  }

  async function syncCustomerToBackend(profile) {
    if (!profile || !profile.email) return null;
    try {
      const res = await fetch('/api/customers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          email: profile.email,
          picture: profile.picture,
          photo: profile.picture,
          shopName: profile.shopName || '',
          phone: profile.phone || '',
          address: profile.address || '',
          city: profile.city || '',
          businessType: profile.businessType || '',
          customCategories: loadSavedCustomCategories(),
          device: detectDeviceType(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.customer) {
        const custEmail = userEmailKey(data.customer.email);
        const curEmail = userEmailKey(currentUser?.email || profile.email);
        if (custEmail !== ADMIN_EMAIL && data.customer.status === 'disabled') {
          showAccountDisabledGate(data.customer.email);
          return data.customer;
        }
        hideAccountDisabledGate();
        if (currentUser && custEmail === curEmail) {
          if (Array.isArray(data.customer.customCategories) && data.customer.customCategories.length) {
            persistCustomCategoriesList([...loadSavedCustomCategories(), ...data.customer.customCategories]);
          }
          currentUser = mergeUserProfile(data.customer, currentUser);
          saveSession();
          renderUserProfile(currentUser);
        }
        return data.customer;
      }
    } catch {}
    return null;
  }

  // --- Silent Refresh & Drive Sync Status ---

  async function refreshAccessTokenSilently() {
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
      if (offlineAuthEnabled) {
        const res = await fetch('/api/auth/refresh', { method: 'POST', cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.accessToken) {
          const err = new DriveAuthError(
            data.revoked
              ? 'Google Drive access revoke ho gaya hai. Kripya dubara Continue with Google karein.'
              : data.error || 'Token refresh failed',
            401
          );
          err.revoked = Boolean(data.revoked);
          throw err;
        }
        accessToken = data.accessToken;
        tokenExpiresAt = Number(data.expiresAt || Date.now() + 3500 * 1000);
        hasRefreshToken = Boolean(data.hasRefreshToken);
        saveSession();
        return accessToken;
      }

      // GIS fallback: wait briefly if GSI script is still loading, then attempt silent prompt='' refresh with login_hint
      const waitForGsi = async (maxWaitMs = 3500) => {
        const start = Date.now();
        while (!window.google?.accounts?.oauth2 && Date.now() - start < maxWaitMs) {
          await new Promise((r) => setTimeout(r, 150));
        }
        return Boolean(window.google?.accounts?.oauth2);
      };

      const gsiReady = googleClientId ? await waitForGsi() : false;
      if (gsiReady && googleClientId) {
        return new Promise((resolve, reject) => {
          const client = window.google.accounts.oauth2.initTokenClient({
            client_id: googleClientId,
            scope: GOOGLE_SCOPES,
            callback: (resp) => {
              if (resp && resp.access_token) {
                accessToken = resp.access_token;
                tokenExpiresAt = Date.now() + Number(resp.expires_in || 3500) * 1000;
                saveSession();
                resolve(accessToken);
              } else {
                const err = new DriveAuthError('Google Drive sync reconnect zaroori hai.', 401);
                err.revoked = true;
                reject(err);
              }
            },
            error_callback: () => {
              const err = new DriveAuthError('Google Drive sync reconnect zaroori hai.', 401);
              err.revoked = true;
              reject(err);
            },
          });
          client.requestAccessToken({
            prompt: '',
            login_hint: currentUser?.email || '',
          });
        });
      }

      const err = new DriveAuthError('Google Drive sync reconnect zaroori hai.', 401);
      err.revoked = true;
      throw err;
    })();

    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  async function ensureFreshToken() {
    if (!accessToken || Date.now() > Number(tokenExpiresAt || 0) - 120000) {
      if (offlineAuthEnabled || hasRefreshToken || Boolean(currentUser)) {
        await refreshAccessTokenSilently();
      }
    }
    return accessToken;
  }

  function driveRun(operation) {
    return withAutoRefresh(
      () => accessToken,
      () => refreshAccessTokenSilently(),
      operation
    );
  }

  function updateDriveStatus(mode, errMsg = '') {
    currentSyncMode = mode;
    currentSyncError = errMsg;
    const avatarBtn = $('btnAccountProfile');
    const syncCard = $('acctSyncCard');
    const acctStatus = $('acctSyncStatus');
    const modalStatus = $('modalSyncStatus');

    if (avatarBtn) avatarBtn.classList.remove('syncing', 'error');
    if (syncCard) syncCard.classList.remove('error');

    const timeLabel = fmtSyncTime(lastSyncAt);

    if (mode === 'syncing') {
      if (avatarBtn) {
        avatarBtn.classList.add('syncing');
        avatarBtn.title = 'Google Drive mein sync ho raha hai...';
      }
      if (acctStatus) acctStatus.textContent = '🔄 Google Drive mein save ho raha hai...';
      if (modalStatus) modalStatus.textContent = '🔄 Google Drive mein save ho raha hai...';
    } else if (mode === 'offline') {
      if (avatarBtn) {
        avatarBtn.classList.add('error');
        avatarBtn.title = 'Offline — changes saved locally, internet aate hi sync honge';
      }
      if (syncCard) syncCard.classList.add('error');
      if (acctStatus) acctStatus.textContent = '📴 Offline · Local saved (auto-sync ready)';
      if (modalStatus) modalStatus.textContent = '📴 Offline · Internet wapas aate hi auto-sync hoga';
    } else if (mode === 'error') {
      if (avatarBtn) {
        avatarBtn.classList.add('error');
        avatarBtn.title = errMsg || 'Sync Error — tap profile icon to reconnect';
      }
      if (syncCard) syncCard.classList.add('error');
      if (acctStatus) acctStatus.textContent = `⚠️ Sync ruka hua hai: ${errMsg || 'Network error'}`;
      if (modalStatus) modalStatus.textContent = `⚠️ Sync ruka hua hai: ${errMsg || 'Network error'}`;
    } else {
      if (avatarBtn) {
        avatarBtn.title = timeLabel
          ? `Google Drive Synced • ${timeLabel}`
          : 'Google Drive Synced';
      }
      if (acctStatus) {
        acctStatus.textContent = timeLabel
          ? `☁️ Synced • ${timeLabel}`
          : '☁️ Synced to Google Drive';
      }
      if (modalStatus) {
        modalStatus.textContent = timeLabel
          ? `☁️ Synced • ${timeLabel} (Google Drive)`
          : '☁️ Synced (Google Drive)';
      }
    }
  }

  const syncQueue = createSyncQueue(
    async (snapshot) => {
      await ensureFreshToken();
      if (!accessToken || !driveFileId) {
        const err = new DriveAuthError('Google Drive session missing hai.');
        err.revoked = true;
        throw err;
      }
      const res = await driveRun((tok) => updateAppDataFile(tok, driveFileId, snapshot));
      if (res && res.modifiedTime) {
        driveModifiedTime = res.modifiedTime;
        saveSession();
      }
      lastSyncAt = Date.now();
      try {
        localStorage.setItem(lastSyncStorageKey(currentUser), String(lastSyncAt));
      } catch {}
      markPendingSync(false);
    },
    (status, err) => {
      if (status === 'syncing') {
        updateDriveStatus('syncing');
      } else if (status === 'synced') {
        updateDriveStatus('synced');
      } else if (status === 'error') {
        if (!navigator.onLine) {
          markPendingSync(true);
          updateDriveStatus('offline');
          return;
        }
        const msg = err?.message || 'Drive sync failed';
        if (err instanceof DriveAuthError && err.revoked) {
          updateDriveStatus('error', msg);
          showToast('Google Drive access revoke ho gaya. Dubara login karein.', true);
        } else if (!(err instanceof DriveAuthError)) {
          markPendingSync(true);
          updateDriveStatus('error', msg);
        }
      }
    }
  );

  const debouncedAutoSync = createDebouncedSync((snapshot) => {
    if (!navigator.onLine) {
      markPendingSync(true);
      updateDriveStatus('offline');
      return;
    }
    syncQueue.enqueue(snapshot).catch(() => {});
  }, 2000);

  function applyMergedBusinessProfile(remoteBp, targetProfile = currentUser) {
    const localBp = extractCurrentBusinessProfile(targetProfile);
    const mergedBp = mergeBusinessProfiles(localBp, remoteBp);
    if (!mergedBp) {
      return { mergedBp: null, shouldPushLocalProfileToDrive: false, shouldSyncBackend: false };
    }

    if (currentUser) {
      currentUser = {
        ...currentUser,
        name: mergedBp.ownerName || currentUser.name || 'User',
        email: mergedBp.email || currentUser.email || '',
        shopName: mergedBp.shopName || '',
        phone: mergedBp.phone || '',
        address: mergedBp.address || '',
        city: mergedBp.city || '',
        businessType: mergedBp.businessType || currentUser.businessType || 'Wholesaler',
        profileUpdatedAt: mergedBp.updatedAt || currentUser.profileUpdatedAt || '',
      };
      saveSession();
      renderUserProfile(currentUser);
    } else {
      saveStoredBusinessProfile(mergedBp);
    }

    state = { ...normalizeState(state), businessProfile: mergedBp };
    const shouldPushLocalProfileToDrive = hasBusinessDetails(localBp) && !hasBusinessDetails(remoteBp);
    const shouldSyncBackend = hasBusinessDetails(remoteBp) && !hasBusinessDetails(localBp);
    return { mergedBp, shouldPushLocalProfileToDrive, shouldSyncBackend };
  }

  function commitStateMutation(nextState) {
    state = buildDriveSnapshot(nextState);
    saveLocalCache(currentUser, state);
    markPendingSync(true);
    renderAll();
    if (!navigator.onLine) {
      updateDriveStatus('offline');
      return;
    }
    updateDriveStatus('syncing');
    debouncedAutoSync.trigger(state);
  }

  async function syncFromDriveIfChanged() {
    if (!currentUser || !driveFileId || syncQueue.isSyncing() || !navigator.onLine) return;
    try {
      await ensureFreshToken();
      if (!accessToken) return;

      if (hasPendingSync()) {
        await syncQueue.enqueue(buildDriveSnapshot(state));
        return;
      }

      const remoteMeta = await driveRun((tok) => findAppDataFile(tok));
      if (
        remoteMeta &&
        remoteMeta.id === driveFileId &&
        remoteMeta.modifiedTime &&
        remoteMeta.modifiedTime !== driveModifiedTime
      ) {
        const remoteData = await driveRun((tok) => downloadAppDataFile(tok, driveFileId));
        driveModifiedTime = remoteMeta.modifiedTime;
        lastSyncAt = Date.now();
        try {
          localStorage.setItem(lastSyncStorageKey(currentUser), String(lastSyncAt));
        } catch {}
        const prevCustomCats = loadSavedCustomCategories();
        state = normalizeState(remoteData);
        const mergedCats = persistCustomCategoriesList([
          ...prevCustomCats,
          ...(remoteData?.customCategories || []),
        ]);
        state.customCategories = mergedCats;
        const { shouldPushLocalProfileToDrive, shouldSyncBackend } = applyMergedBusinessProfile(
          remoteData?.businessProfile,
          currentUser
        );
        saveLocalCache(currentUser, state);
        saveSession();
        renderAll();
        if (shouldSyncBackend && currentUser) {
          syncCustomerToBackend(currentUser);
        }
        if (shouldPushLocalProfileToDrive) {
          markPendingSync(true);
          debouncedAutoSync.trigger(buildDriveSnapshot(state));
        } else {
          updateDriveStatus('synced');
        }
      }
    } catch (err) {
      if (err instanceof DriveAuthError && err.revoked) {
        updateDriveStatus('error', err.message);
      }
    }
  }

  // --- PWA Install ---

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtons() {
    const shouldHide = isStandaloneMode();
    ['btnInstallApp', 'btnAuthInstall'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.classList.toggle('hidden', shouldHide);
    });
  }

  async function triggerInstallPrompt() {
    closeMoreSheet();
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        updateInstallButtons();
      }
      return;
    }
    openModal('installModal');
  }

  // --- Auth & User Profile ---

  function renderUserProfile(user) {
    const name = user?.name || user?.email || 'User';
    const email = user?.email || 'Google Drive Connected';
    $('acctUserName').textContent = name;
    $('acctUserEmail').textContent = email;
    $('acctUserInitial').textContent = name.trim().charAt(0).toUpperCase() || 'G';

    const bizEl = $('acctUserBusinessMeta');
    if (bizEl) {
      const parts = [user?.shopName, user?.phone]
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      if (parts.length) {
        bizEl.textContent = `🏪 ${parts.join(' • ')}`;
        bizEl.classList.remove('hidden');
      } else {
        bizEl.classList.add('hidden');
      }
    }

    const adminBtn = $('btnAdminCustomers');
    if (adminBtn) {
      const isAdmin = String(user?.email || '').toLowerCase() === ADMIN_EMAIL;
      adminBtn.classList.toggle('hidden', !isAdmin);
    }

    const avatarEl = $('acctUserAvatar');
    const initialEl = $('acctUserInitial');
    const headerImg = $('headerAvatarImg');
    const headerFallback = $('headerAvatarFallback');

    if (user?.picture) {
      avatarEl.src = user.picture;
      avatarEl.classList.remove('hidden');
      initialEl.classList.add('hidden');
      avatarEl.onerror = () => {
        avatarEl.classList.add('hidden');
        initialEl.classList.remove('hidden');
      };

      if (headerImg && headerFallback) {
        headerImg.src = user.picture;
        headerImg.classList.remove('hidden');
        headerFallback.classList.add('hidden');
        headerImg.onerror = () => {
          headerImg.classList.add('hidden');
          headerFallback.classList.remove('hidden');
        };
      }
    } else {
      avatarEl.classList.add('hidden');
      initialEl.classList.remove('hidden');
      if (headerImg && headerFallback) {
        headerImg.classList.add('hidden');
        headerFallback.classList.remove('hidden');
      }
    }
  }

  function showAuthGate(errorMsg = '') {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    debouncedAutoSync.cancel();
    closeMoreSheet();
    closeAccountSheet();
    closeFullPage('txnPage');
    closeFullPage('itemPage');
    closeFullPage('scanBillPage');
    currentUser = null;
    accessToken = '';
    tokenExpiresAt = 0;
    hasRefreshToken = false;
    driveFileId = '';
    driveModifiedTime = '';
    adminCustomersData = [];
    adminTicketsData = [];
    scanDraftRows = [];
    state = { items: [], transactions: [], updatedAt: '' };

    $('accountDisabledGate').classList.add('hidden');
    $('appShell').classList.add('hidden');
    $('authGate').classList.remove('hidden');
    $('authConfigNotice').classList.toggle('hidden', Boolean(googleClientId));

    if (errorMsg) {
      $('authError').textContent = errorMsg;
      $('authError').classList.remove('hidden');
    } else {
      $('authError').classList.add('hidden');
    }
    updateInstallButtons();
  }

  function enterAppShell(user) {
    const alreadyOpen = !$('appShell').classList.contains('hidden');
    currentUser = mergeUserProfile(user);
    try {
      lastSyncAt = Number(localStorage.getItem(lastSyncStorageKey(currentUser)) || 0);
    } catch {
      lastSyncAt = 0;
    }
    renderUserProfile(currentUser);
    $('authGate').classList.add('hidden');
    $('accountDisabledGate').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    updateInstallButtons();
    if (!alreadyOpen) {
      navigateTo(activePage || 'home');
    }
    renderAll();

    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          syncFromDriveIfChanged();
          if (navigator.onLine && currentUser) {
            syncCustomerToBackend(currentUser);
          }
        }
      }, 25000);
    }

    if (!alreadyOpen) {
      const emailKey = String(currentUser.email || '').toLowerCase();
      const needsProfile = !currentUser.shopName || !currentUser.phone;
      let profilePrompted = false;
      try {
        profilePrompted = Boolean(emailKey && localStorage.getItem(PROFILE_PROMPTED_PREFIX + emailKey));
      } catch {}

      if (needsProfile && !profilePrompted) {
        try {
          if (emailKey) localStorage.setItem(PROFILE_PROMPTED_PREFIX + emailKey, '1');
        } catch {}
        setTimeout(() => openBusinessProfileModal(true), 350);
      } else {
        try {
          if (!localStorage.getItem(DEMO_SEEN_KEY)) {
            localStorage.setItem(DEMO_SEEN_KEY, '1');
            setTimeout(() => openModal('welcomeDemoModal'), 450);
          }
        } catch {}
      }
    }
  }

  async function initializeDriveAfterAuth(profile) {
    const cached = readLocalCache(profile);
    if (cached) state = cached;

    const driveRes = await driveRun((tok) => loadOrCreateAppData(tok));
    driveFileId = driveRes.fileId;
    driveModifiedTime = driveRes.modifiedTime;

    if (cached && hasPendingSync()) {
      // Flush offline edits made before reload while preserving businessProfile
      state = cached;
      applyMergedBusinessProfile(driveRes.data?.businessProfile, currentUser || profile);
      enterAppShell(currentUser || profile);
      syncQueue.enqueue(buildDriveSnapshot(state)).catch(() => {});
      return;
    }

    const prevCustomCats = loadSavedCustomCategories();
    state = normalizeState(driveRes.data);
    const mergedCats = persistCustomCategoriesList([
      ...prevCustomCats,
      ...(driveRes.data?.customCategories || []),
    ]);
    state.customCategories = mergedCats;
    const { shouldPushLocalProfileToDrive, shouldSyncBackend } = applyMergedBusinessProfile(
      driveRes.data?.businessProfile,
      currentUser || profile
    );
    lastSyncAt = Date.now();
    try {
      localStorage.setItem(lastSyncStorageKey(currentUser), String(lastSyncAt));
    } catch {}
    saveLocalCache(currentUser || profile, state);
    saveSession();
    enterAppShell(currentUser || profile);
    if (shouldSyncBackend && currentUser) {
      syncCustomerToBackend(currentUser);
    }
    if (shouldPushLocalProfileToDrive) {
      markPendingSync(true);
      updateDriveStatus('syncing');
      syncQueue.enqueue(buildDriveSnapshot(state)).catch(() => {});
    } else {
      updateDriveStatus('synced');
    }
  }

  async function completeGoogleLogin(tokenResponse) {
    const loginBtn = $('btnGoogleLogin');
    const loginText = $('btnGoogleLoginText');
    const alreadyInApp = Boolean(currentUser);
    try {
      accessToken = tokenResponse.access_token;
      const expiresIn = Number(tokenResponse.expires_in || 3500);
      tokenExpiresAt = Date.now() + expiresIn * 1000;

      if (!alreadyInApp) {
        loginText.textContent = 'Google Drive connect ho raha hai...';
      }
      const rawProfile = await fetchGoogleUserProfile(accessToken);
      if (
        currentUser &&
        userEmailKey(currentUser.email) &&
        userEmailKey(rawProfile.email) !== userEmailKey(currentUser.email)
      ) {
        state = { items: [], transactions: [], updatedAt: '' };
      }
      const profile = mergeUserProfile(rawProfile, null);
      currentUser = profile;
      saveSession();
      const custRecord = await syncCustomerToBackend(profile);
      if (custRecord && custRecord.status === 'disabled' && userEmailKey(profile.email) !== ADMIN_EMAIL) {
        return;
      }
      await initializeDriveAfterAuth(profile);

      showToast(
        alreadyInApp
          ? '✓ Google Drive dobara connect aur sync ho gaya!'
          : `✓ Swagat hai ${profile.name}! Google Drive auto-sync active hai.`
      );
    } catch (err) {
      if (alreadyInApp) {
        updateDriveStatus('error', err.message || 'Google Drive sync error');
        showToast(err.message || 'Google Drive reconnect nahi ho paya.', true);
      } else {
        showAuthGate(err.message || 'Google Drive se connect nahi ho paya.');
      }
    } finally {
      loginBtn.disabled = false;
      loginText.textContent = 'Continue with Google';
    }
  }

  function startGoogleOAuth(promptMode = 'select_account', loginHint = '') {
    const alreadyInApp = Boolean(currentUser);
    $('authError').classList.add('hidden');
    if (!googleClientId) {
      if (alreadyInApp) {
        updateDriveStatus('error', 'GOOGLE_CLIENT_ID missing');
        showToast('Server par GOOGLE_CLIENT_ID set nahi hai.', true);
        return;
      }
      $('authConfigNotice').classList.remove('hidden');
      $('authError').textContent =
        'GOOGLE_CLIENT_ID configured nahi hai. Server environment mein GOOGLE_CLIENT_ID set karein.';
      $('authError').classList.remove('hidden');
      return;
    }

    if (offlineAuthEnabled) {
      const loginBtn = $('btnGoogleLogin');
      const loginText = $('btnGoogleLoginText');
      loginBtn.disabled = true;
      loginText.textContent = 'Google Login khul raha hai...';
      window.location.href = '/api/auth/google/start';
      return;
    }

    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      const msg = 'Google Sign-In script load ho rahi hai ya internet offline hai. 2 second baad dubara try karein.';
      if (alreadyInApp) {
        updateDriveStatus('error', 'Offline / Google script unavailable');
        showToast(msg, true);
      } else {
        $('authError').textContent = msg;
        $('authError').classList.remove('hidden');
      }
      return;
    }

    const loginBtn = $('btnGoogleLogin');
    const loginText = $('btnGoogleLoginText');
    if (!alreadyInApp) {
      loginBtn.disabled = true;
      loginText.textContent = 'Google account khul raha hai...';
    }

    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: GOOGLE_SCOPES,
      callback: (resp) => {
        if (resp && resp.error) {
          loginBtn.disabled = false;
          loginText.textContent = 'Continue with Google';
          if (alreadyInApp) {
            updateDriveStatus('error', 'Tap dot to reconnect Google Drive');
            showToast('Google Drive reconnect cancel hua — aap offline/local mode mein kaam kar sakte hain.', true);
          } else {
            showAuthGate(`Google login cancel ya fail hua: ${resp.error}`);
          }
          return;
        }
        if (resp && resp.access_token) {
          completeGoogleLogin(resp);
        } else {
          loginBtn.disabled = false;
          loginText.textContent = 'Continue with Google';
        }
      },
      error_callback: () => {
        loginBtn.disabled = false;
        loginText.textContent = 'Continue with Google';
        if (alreadyInApp) {
          updateDriveStatus('error', 'Popup blocked — tap dot to reconnect');
          showToast('Popup block hua. Dot par dubara tap karke Google Drive connect karein.', true);
        } else {
          showAuthGate('Google popup block ho gaya ya band ho gaya. Kripya dubara try karein.');
        }
      },
    });

    const reqOpts = { prompt: promptMode };
    if (loginHint) reqOpts.login_hint = loginHint;
    tokenClient.requestAccessToken(reqOpts);
  }

  async function restoreSessionOnBoot() {
    const params = new URLSearchParams(window.location.search);
    const authErr = params.get('auth_error');
    if (authErr) {
      window.history.replaceState({}, '', '/');
    }

    // 1. Check localStorage.getItem('gh_user_profile') FIRST for instant PWA dashboard boot
    const savedProfile = loadUserProfile();
    const stored = loadStoredSession();
    const storedProfile = savedProfile || stored?.userProfile || stored?.user || null;
    const hasPersistentLogin = Boolean(
      storedProfile && (savedProfile || stored?.isLoggedIn === true || stored?.accessToken)
    );

    if (hasPersistentLogin) {
      accessToken = stored?.accessToken || '';
      tokenExpiresAt = Number(stored?.expiresAt || 0);
      driveFileId = stored?.driveFileId || '';
      driveModifiedTime = stored?.driveModifiedTime || '';

      const cached = readLocalCache(storedProfile);
      if (cached) state = cached;

      currentUser = mergeUserProfile(storedProfile);
      saveSession();

      enterAppShell(currentUser);
      updateDriveStatus(navigator.onLine ? 'syncing' : 'offline');
      if (navigator.onLine) syncCustomerToBackend(currentUser);
    }

    // 2. Fetch runtime config in background
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      const cfg = await res.json().catch(() => ({}));
      googleClientId = String(cfg.googleClientId || '').trim();
      offlineAuthEnabled = Boolean(cfg.offlineAuthEnabled);
      aiScanEnabled = Boolean(cfg.aiScanEnabled);
    } catch {
      googleClientId = '';
    }

    // 3. Server-side offline cookie session check / silent refresh
    if (offlineAuthEnabled) {
      try {
        const sessRes = await fetch('/api/auth/session', { cache: 'no-store' });
        const sess = await sessRes.json().catch(() => ({}));
        if (sess.authenticated && sess.user && sess.accessToken) {
          accessToken = sess.accessToken;
          tokenExpiresAt = Number(sess.expiresAt || Date.now() + 3000 * 1000);
          hasRefreshToken = Boolean(sess.hasRefreshToken);
          currentUser = mergeUserProfile(sess.user);
          saveSession();

          if (!hasPersistentLogin) {
            const cached = readLocalCache(currentUser);
            if (cached) state = cached;
            enterAppShell(currentUser);
            syncCustomerToBackend(currentUser);
          }

          if (navigator.onLine) {
            try {
              await initializeDriveAfterAuth(currentUser);
            } catch (err) {
              updateDriveStatus('error', err.message || 'Drive sync error');
            }
          } else {
            updateDriveStatus('offline');
          }
          return;
        }
        if (hasPersistentLogin) {
          updateDriveStatus(navigator.onLine ? 'error' : 'offline', 'Tap dot to reconnect Google Drive');
          return;
        }
      } catch {
        if (hasPersistentLogin) {
          updateDriveStatus(navigator.onLine ? 'error' : 'offline', 'Offline / slow network');
          return;
        }
      }
    }

    // 4. Persistent localStorage GIS flow — silently renew token in background, NEVER kick user out
    if (hasPersistentLogin) {
      if (!navigator.onLine) {
        updateDriveStatus('offline');
        return;
      }

      try {
        await ensureFreshToken();
        await initializeDriveAfterAuth(currentUser);
      } catch (err) {
        updateDriveStatus('error', err.message || 'Tap dot to reconnect Google Drive');
      }
      return;
    }

    // 5. Only first-time visitors (or after explicit Logout) reach the Login screen
    showAuthGate(authErr || '');
  }

  // --- Navigation & Drawer ---

  function navigateTo(pageName) {
    activePage = pageName;
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === pageName);
    });
    document.querySelectorAll('.page-view').forEach((view) => {
      view.classList.toggle('active', view.id === `page-${pageName}`);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openAccountSheet() {
    closeMoreSheet();
    const el = $('accountSheet');
    if (el) {
      el.classList.add('open');
      el.setAttribute('aria-hidden', 'false');
    }
    $('btnAccountProfile').setAttribute('aria-expanded', 'true');
  }

  function closeAccountSheet() {
    const el = $('accountSheet');
    if (el) {
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    }
    $('btnAccountProfile').setAttribute('aria-expanded', 'false');
  }

  function openMoreSheet() {
    closeAccountSheet();
    $('moreSheet').classList.remove('hidden');
    $('btnMoreMenu').setAttribute('aria-expanded', 'true');
  }

  function closeMoreSheet() {
    $('moreSheet').classList.add('hidden');
    $('btnMoreMenu').setAttribute('aria-expanded', 'false');
  }

  function openFullPage(id) {
    $(id).classList.remove('hidden');
  }

  function closeFullPage(id) {
    $(id).classList.add('hidden');
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // --- 4-Way Language Switcher with Smooth Animation ---

  function applyLanguage(animate = false) {
    const dict = I18N[currentLang] || I18N.hinglish;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (dict[key]) el.placeholder = dict[key];
    });

    const labelMap = {
      english: 'English (EN)',
      hinglish: 'Hinglish (HI-EN)',
      hindi: 'हिंदी (HI)',
      punjabi: 'ਪੰਜਾਬੀ (PA)',
    };
    if ($('sheetLangValue')) $('sheetLangValue').textContent = labelMap[currentLang] || 'Hinglish';

    document.querySelectorAll('[data-lang-pick]').forEach((card) => {
      const isMatch = card.dataset.langPick === currentLang;
      card.classList.toggle('active', isMatch);
      card.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    if (animate) {
      const main = document.querySelector('.main-content');
      if (main) {
        main.classList.remove('lang-fade-in');
        void main.offsetWidth;
        main.classList.add('lang-fade-in');
      }
    }
  }

  function setLanguage(lang) {
    if (!['english', 'hinglish', 'hindi', 'punjabi'].includes(lang)) return;
    currentLang = lang;
    localStorage.setItem('godown_lang', currentLang);
    applyLanguage(true);
    renderAll();
  }

  // --- Interactive 5-Step App Demo ---

  function renderDemoStep() {
    const step = DEMO_STEPS[demoStepIdx] || DEMO_STEPS[0];
    const lang = ['english', 'hindi', 'punjabi'].includes(currentLang) ? currentLang : 'hinglish';
    if (lang === 'hindi') {
      $('demoStepCounter').textContent = `चरण ${demoStepIdx + 1} / ${DEMO_STEPS.length}`;
    } else if (lang === 'punjabi') {
      $('demoStepCounter').textContent = `ਕਦਮ ${demoStepIdx + 1} / ${DEMO_STEPS.length}`;
    } else {
      $('demoStepCounter').textContent = `Step ${demoStepIdx + 1} of ${DEMO_STEPS.length}`;
    }
    $('demoStepIcon').textContent = step.icon;
    $('demoStepTitle').textContent = step.title[lang];
    $('demoStepDesc').textContent = step.desc[lang];
    $('demoStepDots').innerHTML = DEMO_STEPS.map(
      (_, i) => `<span class="demo-dot${i === demoStepIdx ? ' active' : ''}"></span>`
    ).join('');
    $('btnDemoBack').disabled = demoStepIdx === 0;
    $('btnDemoNext').textContent =
      demoStepIdx === DEMO_STEPS.length - 1
        ? lang === 'hindi'
          ? 'पूरा हुआ ✓'
          : lang === 'punjabi'
          ? 'ਪੂਰਾ ਹੋਇਆ ✓'
          : 'Done ✓'
        : I18N[lang].btnNext;
  }

  function openDemoWalkthrough(startIdx = 0) {
    closeMoreSheet();
    closeModal('welcomeDemoModal');
    demoStepIdx = startIdx;
    renderDemoStep();
    openModal('demoGuideModal');
  }

  // --- Notifications & Swipeable Promo Carousel ---

  function getSeenNoticeIds() {
    try {
      const raw = localStorage.getItem(SEEN_NOTICES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function updateBellBadge() {
    const seen = new Set(getSeenNoticeIds());
    const hasUnread = remoteNotifications.some((n) => n && n.id && !seen.has(String(n.id)));
    const dot = $('notifUnreadDot');
    if (dot) dot.classList.toggle('hidden', !hasUnread);
  }

  function openNoticesModal() {
    closeMoreSheet();
    const listEl = $('noticesList');
    if (!remoteNotifications.length) {
      listEl.innerHTML = `<div class="m-empty-card">Abhi koi nayi notification nahi hai.</div>`;
    } else {
      listEl.innerHTML = remoteNotifications
        .map((n) => {
          const actionHtml = n.actionUrl
            ? `<a href="${esc(n.actionUrl)}" target="_blank" rel="noopener" class="notice-card-action">${esc(
                n.actionLabel || 'Open Link'
              )} ↗</a>`
            : '';
          return `
            <article class="notice-card">
              <div class="notice-card-head">
                <div class="notice-card-title">${esc(n.title)}</div>
                ${n.date ? `<span class="notice-card-date">${esc(n.date)}</span>` : ''}
              </div>
              <p class="notice-card-msg">${esc(n.message)}</p>
              ${actionHtml}
            </article>`;
        })
        .join('');
    }

    const allIds = [...new Set([...getSeenNoticeIds(), ...remoteNotifications.map((n) => String(n.id || '')).filter(Boolean)])];
    try {
      localStorage.setItem(SEEN_NOTICES_KEY, JSON.stringify(allIds));
    } catch {}
    updateBellBadge();
    openModal('noticesModal');
  }

  function setCarouselSlide(nextIdx) {
    if (!carouselSlides.length) return;
    carouselIndex = ((nextIdx % carouselSlides.length) + carouselSlides.length) % carouselSlides.length;
    const track = $('promoSlidesTrack');
    if (track) {
      track.style.transform = `translateX(-${carouselIndex * 100}%)`;
    }
    const dots = $('carouselDots');
    if (dots) {
      dots.querySelectorAll('.promo-dot').forEach((d, idx) => {
        d.classList.toggle('active', idx === carouselIndex);
      });
    }
  }

  function startCarouselAutoPlay() {
    if (carouselTimer) {
      clearInterval(carouselTimer);
      carouselTimer = null;
    }
    if (carouselSlides.length <= 1) return;
    carouselTimer = setInterval(() => {
      setCarouselSlide(carouselIndex + 1);
    }, 4000);
  }

  function renderPromoCarousel() {
    const section = $('promoCarouselSection');
    if (!section) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(PROMO_DISMISSED_KEY) === '1';
    } catch {}

    if (dismissed || !carouselSlides.length) {
      section.classList.add('hidden');
      if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
      }
      return;
    }

    section.classList.remove('hidden');
    const track = $('promoSlidesTrack');
    const dotsEl = $('carouselDots');

    track.innerHTML = carouselSlides
      .map((ad) => {
        const bgStyle = ad.imageUrl
          ? `background-image: linear-gradient(rgba(15,23,42,0.7), rgba(15,23,42,0.82)), url('${esc(ad.imageUrl)}');`
          : `background: ${esc(ad.gradient || 'linear-gradient(135deg, #1e1b4b, #0284c7)')};`;
        const ctaHtml = ad.ctaUrl
          ? `<a href="${esc(ad.ctaUrl)}" target="_blank" rel="noopener" class="promo-slide-cta">${esc(
              ad.ctaText || 'Explore Now ↗'
            )}</a>`
          : '';
        return `
          <div class="promo-slide" style="${bgStyle}">
            <div class="promo-slide-content">
              ${ad.badge ? `<span class="promo-slide-badge">${esc(ad.badge)}</span>` : ''}
              <h3 class="promo-slide-title">${esc(ad.title)}</h3>
              <p class="promo-slide-desc">${esc(ad.description)}</p>
            </div>
            ${ctaHtml}
          </div>`;
      })
      .join('');

    dotsEl.innerHTML =
      carouselSlides.length > 1
        ? carouselSlides
            .map(
              (_, i) =>
                `<button type="button" class="promo-dot${i === carouselIndex ? ' active' : ''}" data-slide-idx="${i}" aria-label="Slide ${
                  i + 1
                }"></button>`
            )
            .join('')
        : '';

    setCarouselSlide(0);
    startCarouselAutoPlay();
  }

  async function loadRemoteNoticesAndAds() {
    try {
      const res = await fetch(`/notices.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.supportWhatsapp === 'string' && data.supportWhatsapp.trim()) {
          supportWhatsapp = data.supportWhatsapp.trim();
        }
        if (typeof data?.supportEmail === 'string' && data.supportEmail.trim()) {
          supportEmail = data.supportEmail.trim();
        }
        if (Array.isArray(data?.notifications) && data.notifications.length > 0) {
          remoteNotifications = data.notifications;
        }
        if (Array.isArray(data?.carouselAds) && data.carouselAds.length > 0) {
          carouselSlides = data.carouselAds;
        }
      }
    } catch {
      // Offline / network fallback uses DEFAULT_NOTICES_CONFIG
    }
    updateBellBadge();
    renderPromoCarousel();
  }

  // --- Business Profile, Customer Support & Owner Admin Directory ---

  function openBusinessProfileModal(isFirstTime = false) {
    closeMoreSheet();
    closeAccountSheet();
    const bp = extractCurrentBusinessProfile(currentUser);
    const u = mergeUserProfile(bp || {}, currentUser || {});
    $('bpModalTitle').textContent = isFirstTime
      ? '🏪 Complete Your Business Profile'
      : '🏪 My Business Profile';
    $('bpOwnerName').value = u.name && u.name !== 'User' ? u.name : bp?.ownerName || '';
    $('bpEmail').value = u.email || bp?.email || '';
    $('bpShopName').value = u.shopName || bp?.shopName || '';
    $('bpPhone').value = u.phone || bp?.phone || '';
    if ($('bpAddress')) $('bpAddress').value = u.address || bp?.address || '';
    $('bpCity').value = u.city || bp?.city || '';
    const savedType = u.businessType || bp?.businessType || 'Wholesaler';
    const typeSelect = $('bpBusinessType');
    typeSelect.value = [...typeSelect.options].some((o) => o.value === savedType)
      ? savedType
      : 'Wholesaler';
    openModal('businessProfileModal');
  }

  function cleanPhoneDigits(num) {
    return String(num || '').replace(/[^0-9]/g, '');
  }

  function formatWaLink(phone, text = '') {
    const digits = cleanPhoneDigits(phone);
    if (!digits) return '';
    const withCountry = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${withCountry}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  }

  function openSupportModal() {
    closeMoreSheet();
    const u = currentUser || {};
    const digits = cleanPhoneDigits(supportWhatsapp);
    const helpMsg = `Namaste JPS Studio! Mujhe Godown Hisaab app mein madad chahiye.${
      u.shopName ? ` (Shop: ${u.shopName})` : ''
    }`;
    const waBtn = $('btnSupportWhatsapp');
    if (digits && !String(supportWhatsapp).includes('X')) {
      waBtn.href = `https://wa.me/${digits}?text=${encodeURIComponent(helpMsg)}`;
      waBtn.onclick = null;
    } else {
      waBtn.href = `https://wa.me/?text=${encodeURIComponent(helpMsg)}`;
    }
    $('btnSupportEmail').href = `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent(
      'Godown Hisaab Support'
    )}`;
    $('supportName').value = u.name || '';
    $('supportContact').value = u.phone || u.email || '';
    $('supportMessage').value = '';
    openModal('supportModal');
  }

  function fmtTxnQtyDisplay(t) {
    const loose = Math.round(Number(t?.loosePcs || 0));
    if (loose > 0) {
      const main = t?.mainQty !== undefined ? Number(t.mainQty) : Math.floor(Number(t?.qty || 0));
      return `${fmtNum(main)} ${t?.unit || 'Pcs'}, ${fmtNum(loose)} Pcs`;
    }
    return `${fmtNum(t?.qty || 0)} ${t?.unit || 'Pcs'}`;
  }

  function renderAdminCustomersList() {
    const q = $('adminCustomerSearch').value.trim();
    if ($('btnClearAdminSearch')) $('btnClearAdminSearch').classList.toggle('hidden', !q);
    const filtered = smartAlphabetSearch(
      adminCustomersData,
      q,
      (c) => c.shopName || c.name || c.email || '',
      (c) => [c.shopName, c.name, c.email, c.phone, c.address, c.city, c.businessType].filter(Boolean).join(' '),
      'asc'
    );

    $('adminTotalCustomers').textContent = `${adminCustomersData.length} Users`;

    if (!filtered.length) {
      $('adminCustomersList').innerHTML = `<div class="m-empty-card">Koi customer record nahi mila.</div>`;
      return;
    }

    $('adminCustomersList').innerHTML = filtered
      .map((c) => {
        const phoneDigits = cleanPhoneDigits(c.phone);
        const waHref = formatWaLink(c.phone, `Namaste ${c.name || ''}, Godown Hisaab (JPS Studio) ki taraf se sampark!`);
        const lastActiveStr = c.lastActive ? new Date(c.lastActive).toLocaleString() : '—';
        const isDisabled = c.status === 'disabled';
        const isSelfAdmin = userEmailKey(c.email) === ADMIN_EMAIL;
        const avatarUrl = c.photo || c.picture || '';
        const initial = String(c.name || c.email || 'U').trim().charAt(0).toUpperCase();

        return `
          <article class="admin-card${isDisabled ? ' is-disabled' : ''}">
            <div class="admin-card-head">
              <div class="admin-user-identity">
                ${
                  avatarUrl
                    ? `<img src="${esc(avatarUrl)}" alt="" class="admin-avatar" referrerpolicy="no-referrer" onerror="this.style.display='none'; this.nextElementSibling.style.display='grid';" /><div class="admin-avatar-fallback" style="display:none;">${esc(initial)}</div>`
                    : `<div class="admin-avatar-fallback">${esc(initial)}</div>`
                }
                <div style="min-width:0;">
                  <div class="admin-card-title">${esc(c.shopName || 'Shop Name Pending')}</div>
                  <div class="admin-card-sub">Owner: <strong>${esc(c.name || '—')}</strong> · ${esc(c.email)}</div>
                </div>
              </div>
              <div class="admin-status-wrap">
                <span class="pill ${isDisabled ? 'pill-danger' : 'pill-in'}">${isDisabled ? 'Disabled' : 'Active'}</span>
                ${
                  !isSelfAdmin
                    ? `<label class="admin-switch" title="${isDisabled ? 'Account Chalu Karein' : 'Account Band Karein'}">
                        <input type="checkbox" data-toggle-customer-status="${esc(c.email)}" ${!isDisabled ? 'checked' : ''} />
                        <span class="admin-switch-track"></span>
                        <span class="admin-switch-label">${isDisabled ? 'Band' : 'Chalu'}</span>
                      </label>`
                    : '<span class="pill pill-neutral">Admin</span>'
                }
              </div>
            </div>
            ${
              c.address
                ? `<div class="admin-address-line">🏠 <strong>Address:</strong> ${esc(c.address)}</div>`
                : ''
            }
            <div class="admin-meta-grid">
              <span>📞 ${esc(c.phone || 'Not provided')}</span>
              <span>📍 ${esc(c.city || '—')}</span>
              <span>🏷️ ${esc(c.businessType || '—')}</span>
              <span>📱 ${esc(c.device || 'Web')} · 🕒 ${esc(lastActiveStr)}</span>
            </div>
            <div class="admin-card-actions">
              ${
                phoneDigits
                  ? `<a href="tel:${esc(phoneDigits)}" class="btn btn-primary btn-sm">📞 Call</a>`
                  : ''
              }
              ${
                waHref
                  ? `<a href="${esc(waHref)}" target="_blank" rel="noopener" class="btn btn-in btn-sm">💬 WhatsApp</a>`
                  : ''
              }
              <a href="mailto:${esc(c.email)}" class="btn btn-ghost btn-sm">✉️ Email</a>
            </div>
          </article>`;
      })
      .join('');
  }

  function renderAdminTicketsList() {
    $('adminTicketCount').textContent = adminTicketsData.length;
    if (!adminTicketsData.length) {
      $('adminTicketsList').innerHTML = `<div class="m-empty-card">Abhi koi support message nahi aaya hai.</div>`;
      return;
    }

    $('adminTicketsList').innerHTML = adminTicketsData
      .map((t) => {
        const isResolved = t.status === 'resolved';
        const waHref = formatWaLink(t.phone, `Namaste ${t.name}, aapke Godown Hisaab support message ka jawab: `);
        const timeStr = t.createdAt ? new Date(t.createdAt).toLocaleString() : '';
        return `
          <article class="admin-card">
            <div class="admin-card-head">
              <div>
                <div class="admin-card-title">${esc(t.name)}${t.shopName ? ` (${esc(t.shopName)})` : ''}</div>
                <div class="admin-card-sub">${esc(t.phone || t.email || '—')} · ${esc(timeStr)}</div>
              </div>
              <span class="pill ${isResolved ? 'pill-in' : 'pill-out'}">${isResolved ? 'Resolved' : 'Open'}</span>
            </div>
            <p style="margin:6px 0 10px; font-size:0.86rem; color:var(--text);">${esc(t.message)}</p>
            <div class="admin-card-actions">
              ${waHref ? `<a href="${esc(waHref)}" target="_blank" rel="noopener" class="btn btn-in btn-sm">💬 WhatsApp Reply</a>` : ''}
              ${t.email ? `<a href="mailto:${esc(t.email)}" class="btn btn-ghost btn-sm">✉️ Email</a>` : ''}
              <button type="button" class="btn btn-ghost btn-sm" data-toggle-ticket="${esc(t.id)}" data-next-status="${
          isResolved ? 'open' : 'resolved'
        }">
                ${isResolved ? 'Reopen' : '✓ Mark Resolved'}
              </button>
            </div>
          </article>`;
      })
      .join('');
  }

  async function openAdminModal() {
    closeMoreSheet();
    closeAccountSheet();
    openModal('adminModal');
    $('adminCustomersList').innerHTML = `<div class="m-empty-card">Loading customers...</div>`;
    $('adminTicketsList').innerHTML = `<div class="m-empty-card">Loading messages...</div>`;

    const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    try {
      const [custRes, tktRes] = await Promise.all([
        fetch('/api/admin/customers', { headers, cache: 'no-store' }),
        fetch('/api/admin/support-tickets', { headers, cache: 'no-store' }),
      ]);
      if (custRes.status === 403 || tktRes.status === 403) {
        if (accessToken || offlineAuthEnabled) {
          await refreshAccessTokenSilently().catch(() => {});
        }
        const retryHeaders = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
        const [c2, t2] = await Promise.all([
          fetch('/api/admin/customers', { headers: retryHeaders, cache: 'no-store' }),
          fetch('/api/admin/support-tickets', { headers: retryHeaders, cache: 'no-store' }),
        ]);
        const cd = await c2.json().catch(() => ({}));
        const td = await t2.json().catch(() => ({}));
        adminCustomersData = Array.isArray(cd.customers) ? cd.customers : [];
        adminTicketsData = Array.isArray(td.tickets) ? td.tickets : [];
      } else {
        const cd = await custRes.json().catch(() => ({}));
        const td = await tktRes.json().catch(() => ({}));
        adminCustomersData = Array.isArray(cd.customers) ? cd.customers : [];
        adminTicketsData = Array.isArray(td.tickets) ? td.tickets : [];
      }
      renderAdminCustomersList();
      renderAdminTicketsList();
    } catch {
      $('adminCustomersList').innerHTML = `<div class="m-empty-card">Admin data load nahi ho paya.</div>`;
    }
  }

  function exportCustomersExcel() {
    const header = [
      'Shop Name',
      'Owner Name',
      'Phone',
      'Email',
      'Full Address',
      'City / State',
      'Business Type',
      'Status',
      'Device',
      'Joined At',
      'Last Active',
    ];
    const rows = adminCustomersData.map((c) =>
      [
        c.shopName,
        c.name,
        c.phone,
        c.email,
        c.address || '',
        c.city,
        c.businessType,
        c.status || 'active',
        c.device,
        c.joinedAt,
        c.lastActive,
      ]
        .map(csvCell)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    downloadFile(`godown-customers-${todayStr()}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    showToast('Customers Excel file download ho gayi!');
  }

  // --- Rendering ---

  function getItemTotals(itemId) {
    let totalIn = 0;
    let totalOut = 0;
    for (const t of state.transactions) {
      if (t.itemId !== itemId) continue;
      if (t.type === 'IN') totalIn += Number(t.qty || 0);
      else if (t.type === 'OUT') totalOut += Number(t.qty || 0);
    }
    return { totalIn, totalOut };
  }

  function renderHome() {
    const today = todayStr();
    let totalQty = 0;
    let totalBuyVal = 0;
    let totalSellVal = 0;
    const lowItems = [];
    let zeroCount = 0;

    for (const it of state.items) {
      const stock = Number(it.stock || 0);
      const loose = Number(it.looseStock || 0);
      totalQty += stock;
      totalBuyVal += stock * Number(it.buyPrice || 0);
      totalSellVal += stock * Number(it.sellPrice || 0);
      if (stock <= 0 && loose <= 0) zeroCount++;
      if (stock <= Number(it.minStock || 0) && loose === 0) lowItems.push(it);
    }

    let todayIn = 0;
    let todayOut = 0;
    let todaySaleAmt = 0;
    for (const t of state.transactions) {
      if (t.date !== today) continue;
      if (t.type === 'IN') todayIn += Number(t.qty || 0);
      if (t.type === 'OUT') {
        todayOut += Number(t.qty || 0);
        todaySaleAmt += Number(t.total || 0);
      }
    }

    $('kpiTotalQty').textContent = fmtNum(totalQty);
    $('kpiTotalItems').textContent = state.items.length;
    $('kpiStockValue').textContent = fmtMoney(totalBuyVal);
    $('kpiPotentialSale').textContent =
      currentLang === 'english'
        ? `Sale Val: ${fmtMoney(totalSellVal)}`
        : currentLang === 'hindi'
        ? `बिक्री मूल्य: ${fmtMoney(totalSellVal)}`
        : currentLang === 'punjabi'
        ? `ਵਿਕਰੀ ਮੁੱਲ: ${fmtMoney(totalSellVal)}`
        : `Bikri: ${fmtMoney(totalSellVal)}`;
    $('kpiTodayIn').textContent = `+${fmtNum(todayIn)} ${
      currentLang === 'english'
        ? 'In'
        : currentLang === 'hindi'
        ? 'आया'
        : currentLang === 'punjabi'
        ? 'ਆਇਆ'
        : 'Aaya'
    }`;
    $('kpiTodayOut').textContent = `−${fmtNum(todayOut)} ${
      currentLang === 'english'
        ? 'Out'
        : currentLang === 'hindi'
        ? 'बिका'
        : currentLang === 'punjabi'
        ? 'ਵਿਕਿਆ'
        : 'Bika'
    }`;
    $('kpiTodaySales').textContent =
      currentLang === 'english'
        ? `Sales: ${fmtMoney(todaySaleAmt)}`
        : currentLang === 'hindi'
        ? `बिक्री: ${fmtMoney(todaySaleAmt)}`
        : currentLang === 'punjabi'
        ? `ਵਿਕਰੀ: ${fmtMoney(todaySaleAmt)}`
        : `Bikri: ${fmtMoney(todaySaleAmt)}`;

    $('kpiLowCount').textContent = lowItems.length;
    const kpiAlertCard = $('btnKpiLowStock');
    if (lowItems.length > 0) {
      kpiAlertCard.classList.add('has-alerts');
      $('kpiLowMeta').textContent =
        currentLang === 'english'
          ? `${zeroCount} out, ${lowItems.length - zeroCount} low`
          : currentLang === 'hindi'
          ? `${zeroCount} खत्म, ${lowItems.length - zeroCount} कम`
          : currentLang === 'punjabi'
          ? `${zeroCount} ਖਤਮ, ${lowItems.length - zeroCount} ਘੱਟ`
          : `${zeroCount} khatam, ${lowItems.length - zeroCount} kam`;
    } else {
      kpiAlertCard.classList.remove('has-alerts');
      $('kpiLowMeta').textContent =
        currentLang === 'english'
          ? 'All OK'
          : currentLang === 'hindi'
          ? 'सब ठीक है'
          : currentLang === 'punjabi'
          ? 'ਸਭ ਠੀਕ ਹੈ'
          : 'Sab OK hai';
    }

    const banner = $('lowStockBanner');
    if (lowItems.length === 0) {
      banner.classList.add('hidden');
    } else {
      banner.classList.remove('hidden');
      $('lowStockBannerTitle').textContent =
        currentLang === 'english'
          ? `${lowItems.length} item(s) running low or out of stock!`
          : currentLang === 'hindi'
          ? `${lowItems.length} आइटम कम या खत्म हो रहे हैं!`
          : currentLang === 'punjabi'
          ? `${lowItems.length} ਆਈਟਮ ਘੱਟ ਜਾਂ ਖਤਮ ਹੋ ਰਹੇ ਹਨ!`
          : `${lowItems.length} item(s) kam ya khatam ho rahe hain!`;
    }

    const hasItems = state.items.length > 0;
    $('homeEmptyState').classList.toggle('hidden', hasItems);
    renderHomeSearchResults();

    const recent = state.transactions.slice(0, 5);
    const recentCard = $('homeRecentCard');
    if (!hasItems || recent.length === 0) {
      recentCard.classList.add('hidden');
    } else {
      recentCard.classList.remove('hidden');
      $('homeRecentList').innerHTML = recent
        .map((tItem) => {
          const isIn = tItem.type === 'IN';
          return `
            <div class="recent-row">
              <div class="recent-left">
                <div class="recent-item">${esc(tItem.itemName)}</div>
                <div class="recent-meta">${esc(tItem.date)}${tItem.party ? ` · ${esc(tItem.party)}` : ''}</div>
              </div>
              <div class="recent-right">
                <div class="${isIn ? 'text-in' : 'text-out'}" style="font-weight:800; font-size:0.88rem;">
                  ${isIn ? '+' : '−'}${esc(fmtTxnQtyDisplay(tItem))}
                </div>
                <div class="recent-meta">${fmtMoney(tItem.total)}</div>
              </div>
            </div>`;
        })
        .join('');
    }
  }

  function renderHomeSearchResults() {
    const inputEl = $('homeQuickSearch');
    const resEl = $('homeSearchResults');
    const clearBtn = $('btnClearHomeSearch');
    if (!inputEl || !resEl) return;

    const q = inputEl.value.trim();
    if (clearBtn) clearBtn.classList.toggle('hidden', !q);
    if (!q) {
      resEl.classList.add('hidden');
      resEl.innerHTML = '';
      return;
    }

    const matches = smartAlphabetSearch(
      state.items,
      q,
      (it) => it.name,
      (it) => `${it.name} ${it.sku || ''} ${it.category || ''} ${it.location || ''}`,
      'asc'
    );

    resEl.classList.remove('hidden');
    if (!matches.length) {
      resEl.innerHTML = `<div class="home-search-empty">${esc(t('noMatchMsg'))}</div>`;
      return;
    }

    resEl.innerHTML = matches
      .slice(0, 12)
      .map(
        (it) => `
        <div class="home-search-row">
          <div class="home-search-info">
            <strong>${esc(it.name)}</strong>
            <small>${esc(it.category || 'General')} · ${esc(formatStockDisplay(it))}</small>
          </div>
          <div class="home-search-actions">
            <button type="button" class="icon-btn in" data-quick-in="${esc(it.id)}">${esc(t('btnInShort'))}</button>
            <button type="button" class="icon-btn out" data-quick-out="${esc(it.id)}">${esc(t('btnOutShort'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function fmtShortDisplayDate(isoStr) {
    if (!isoStr) return '';
    try {
      const [y, m, d] = isoStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return isoStr;
    }
  }

  function isoDateOffset(daysOffset) {
    const d = new Date(Date.now() + daysOffset * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }

  function formatShortDayMonth(dateObj = new Date()) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = months[dateObj.getMonth()] || '';
    return `${dd} ${mm}`;
  }

  function renderReportQuickDates() {
    const bar = $('reportQuickDates');
    if (!bar) return;
    const activePreset = reportFilters.datePreset === 'this_week' ? '7days' : reportFilters.datePreset;
    const shortToday = formatShortDayMonth();
    const labels = {
      today: activePreset === 'today' ? `${t('periodToday')} · ${shortToday}` : t('periodToday'),
      '7days': currentLang === 'english' || currentLang === 'hinglish' ? '7 Days' : t('period7Days'),
      this_month: t('periodMonth'),
      all: t('periodAll'),
    };
    bar.querySelectorAll('[data-report-date]').forEach((btn) => {
      const key = btn.dataset.reportDate;
      const isActive = key === activePreset;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
      if (labels[key]) btn.textContent = labels[key];
    });
  }

  function getPresetDateBounds(preset, mode = 'ledger') {
    const now = new Date();
    const today = todayStr();
    if (preset === 'today') return { from: today, to: today, label: t('lblToday') };
    if (preset === 'yesterday') {
      const yest = isoDateOffset(-1);
      return { from: yest, to: yest, label: t('lblYesterday') };
    }
    if (preset === 'this_week' || preset === '7days') {
      const start = isoDateOffset(-6);
      return {
        from: start,
        to: today,
        label: preset === 'this_week' ? t('lblThisWeek') : t('period7Days'),
      };
    }
    if (preset === 'this_month') {
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { from: start, to: today, label: t('lblThisMonth') };
    }
    if (preset === 'last_month') {
      const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0);
      const fmt = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { from: fmt(prevStart), to: fmt(prevEnd), label: t('lblLastMonth') };
    }
    if (preset === 'all') {
      return { from: '', to: '', label: mode === 'report' ? t('periodAll') : t('lblAllDates') };
    }
    return { from: '', to: '', label: t('lblCustomRange') };
  }

  function renderActiveFilterStrip(barEl, summaryParts, resetTarget) {
    if (!barEl) return;
    if (!summaryParts.length) {
      barEl.classList.add('hidden');
      barEl.innerHTML = '';
      return;
    }
    barEl.classList.remove('hidden');
    barEl.innerHTML = `
      <span class="active-summary-chip">${esc(t('lblShowing'))} ${esc(summaryParts.join(' · '))}</span>
      <button type="button" class="btn-link" data-reset-filters="${esc(resetTarget)}">${esc(t('btnClearAll'))}</button>
    `;
  }

  function updateFilterBadgesAndSummary() {
    // Stock badge + summary strip
    const stockCount =
      (stockFilters.category !== 'ALL' ? 1 : 0) +
      (stockFilters.status !== 'ALL' ? 1 : 0) +
      (stockFilters.sort !== 'nameAsc' ? 1 : 0);
    const stockBtn = $('btnStockFilterOpen');
    const stockBadge = $('stockFilterBadge');
    if (stockBtn && stockBadge) {
      stockBtn.classList.toggle('has-active', stockCount > 0);
      stockBadge.textContent = String(stockCount);
      stockBadge.classList.toggle('hidden', stockCount === 0);
    }
    const stockParts = [];
    if (stockFilters.category !== 'ALL') stockParts.push(stockFilters.category);
    if (stockFilters.status !== 'ALL') {
      stockParts.push(
        stockFilters.status === 'LOW'
          ? t('statusLow')
          : stockFilters.status === 'OUT'
          ? t('statusOut')
          : t('lblInStockOnly')
      );
    }
    renderActiveFilterStrip($('stockActiveFilterBar'), stockParts, 'stock');

    // Ledger badge + summary strip
    const ledgerCount =
      (ledgerFilters.type !== 'ALL' ? 1 : 0) +
      (ledgerFilters.category !== 'ALL' ? 1 : 0) +
      (ledgerFilters.itemId !== 'ALL' ? 1 : 0) +
      (ledgerFilters.datePreset !== 'all' ? 1 : 0) +
      (ledgerFilters.sort !== 'newest' ? 1 : 0);
    const ledgerBtn = $('btnLedgerFilterOpen');
    const ledgerBadge = $('ledgerFilterBadge');
    if (ledgerBtn && ledgerBadge) {
      ledgerBtn.classList.toggle('has-active', ledgerCount > 0);
      ledgerBadge.textContent = String(ledgerCount);
      ledgerBadge.classList.toggle('hidden', ledgerCount === 0);
    }
    const ledgerParts = [];
    if (ledgerFilters.type !== 'ALL') {
      ledgerParts.push(ledgerFilters.type === 'IN' ? t('lblStockInOnly') : t('lblStockOutOnly'));
    }
    if (ledgerFilters.category !== 'ALL') ledgerParts.push(ledgerFilters.category);
    if (ledgerFilters.itemId !== 'ALL') {
      const itObj = state.items.find((i) => i.id === ledgerFilters.itemId);
      if (itObj) ledgerParts.push(itObj.name);
    }
    if (ledgerFilters.datePreset !== 'all') {
      ledgerParts.push(
        ledgerFilters.datePreset === 'custom'
          ? `${ledgerFilters.fromDate || '...'} - ${ledgerFilters.toDate || '...'}`
          : getPresetDateBounds(ledgerFilters.datePreset, 'ledger').label
      );
    }
    renderActiveFilterStrip($('ledgerActiveFilterBar'), ledgerParts, 'ledger');

    // Report badge + summary chip
    const reportCount =
      (reportFilters.datePreset !== 'today' ? 1 : 0) +
      (reportFilters.category !== 'ALL' ? 1 : 0) +
      (reportFilters.type !== 'ALL' ? 1 : 0) +
      (reportFilters.sort !== 'nameAsc' ? 1 : 0);
    const reportBtn = $('btnReportFilterOpen');
    const reportBadge = $('reportFilterBadge');
    if (reportBtn && reportBadge) {
      reportBtn.classList.toggle('has-active', reportCount > 0);
      reportBadge.textContent = String(reportCount);
      reportBadge.classList.toggle('hidden', reportCount === 0);
    }
    const reportChip = $('reportActiveSummaryChip');
    if (reportChip) {
      const rParts = [];
      rParts.push(
        reportFilters.datePreset === 'custom'
          ? `${reportFilters.fromDate || '...'} – ${reportFilters.toDate || '...'}`
          : reportFilters.datePreset === 'today'
          ? `${t('lblToday')} · ${formatShortDayMonth()}`
          : getPresetDateBounds(reportFilters.datePreset, 'report').label
      );
      if (reportFilters.category !== 'ALL') rParts.push(reportFilters.category);
      if (reportFilters.type !== 'ALL') {
        rParts.push(reportFilters.type === 'IN' ? t('lblStockInOnly') : t('lblStockOutOnly'));
      }
      reportChip.textContent = `${t('lblShowing')} ${rParts.join(' · ')}`;
    }
    renderReportQuickDates();
  }

  function populateFilters() {
    const categories = getAllCategories();
    if (stockFilters.category !== 'ALL' && !categories.includes(stockFilters.category)) {
      stockFilters.category = 'ALL';
    }
    if (reportFilters.category !== 'ALL' && !categories.includes(reportFilters.category)) {
      reportFilters.category = 'ALL';
    }
    if (ledgerFilters.category !== 'ALL' && !categories.includes(ledgerFilters.category)) {
      ledgerFilters.category = 'ALL';
    }
    if (ledgerFilters.itemId !== 'ALL' && !state.items.some((i) => i.id === ledgerFilters.itemId)) {
      ledgerFilters.itemId = 'ALL';
    }
    updateFilterBadgesAndSummary();
  }

  function renderStockPage() {
    const hasItems = state.items.length > 0;
    $('stockTableWrap').classList.toggle('hidden', !hasItems);
    $('stockCardsList').classList.toggle('hidden', !hasItems);
    $('stockEmptyState').classList.toggle('hidden', hasItems);
    updateFilterBadgesAndSummary();
    if (!hasItems) return;

    const query = $('stockSearch').value.trim();
    if ($('btnClearStockSearch')) $('btnClearStockSearch').classList.toggle('hidden', !query);
    const { category: catFilter, status: statusFilter, sort: sortMode } = stockFilters;

    const filtered = state.items.filter((it) => {
      const itemCat = String(it.category || 'General');
      if (catFilter !== 'ALL' && itemCat !== catFilter) return false;
      const isZero = it.stock <= 0 && Number(it.looseStock || 0) <= 0;
      const isLow = it.stock <= it.minStock && Number(it.looseStock || 0) === 0;
      if (statusFilter === 'LOW' && !isLow) return false;
      if (statusFilter === 'OUT' && !isZero) return false;
      if (statusFilter === 'OK' && isLow) return false;
      return true;
    });

    let list;
    if (query || sortMode === 'nameAsc' || sortMode === 'nameDesc') {
      list = smartAlphabetSearch(
        filtered,
        query,
        (it) => it.name,
        (it) => `${it.name} ${it.sku || ''} ${it.category || ''} ${it.location || ''}`,
        sortMode === 'nameDesc' ? 'desc' : 'asc'
      );
    } else {
      list = filtered.slice().sort((a, b) => {
        if (sortMode === 'stockAsc') return Number(a.stock || 0) - Number(b.stock || 0);
        if (sortMode === 'stockDesc') return Number(b.stock || 0) - Number(a.stock || 0);
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
    }

    if (list.length === 0) {
      $('stockTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          ${esc(t('noMatchMsg'))}
        </td></tr>`;
      $('stockCardsList').innerHTML = `<div class="m-empty-card">${esc(t('noMatchMsg'))}</div>`;
      return;
    }

    $('stockTableBody').innerHTML = list
      .map((it) => {
        const totals = getItemTotals(it.id);
        const stockVal = it.stock * it.buyPrice;
        let badgeCls = 'stock-ok';
        let rowCls = '';
        let statusNote = it.piecesPerUnit > 0 ? `1 ${it.unit} = ${it.piecesPerUnit} Pcs` : 'OK';
        if (it.stock <= 0 && Number(it.looseStock || 0) <= 0) {
          badgeCls = 'stock-zero';
          rowCls = 'row-out';
          statusNote = t('statusOut');
        } else if (it.stock <= it.minStock && Number(it.looseStock || 0) === 0) {
          badgeCls = 'stock-low';
          rowCls = 'row-low';
          statusNote = `${t('statusLow')} (Min ${fmtNum(it.minStock)})`;
        }

        return `
          <tr class="${rowCls}">
            <td>
              <div class="item-title">${esc(it.name)}</div>
              <div class="item-meta">${esc(it.category || 'General')}${it.sku ? ` · SKU: ${esc(it.sku)}` : ''}</div>
            </td>
            <td><span class="location-tag">${esc(it.location || 'Main Godown')}</span></td>
            <td class="num text-in"><strong>+${fmtNum(totals.totalIn)}</strong> ${esc(it.unit)}</td>
            <td class="num text-out"><strong>−${fmtNum(totals.totalOut)}</strong> ${esc(it.unit)}</td>
            <td class="num">
              <span class="stock-badge ${badgeCls}">${esc(formatStockDisplay(it))}</span>
              <div class="item-meta">${esc(statusNote)}</div>
            </td>
            <td class="num">
              <div>${esc(t('colPurchaseAmt').replace(' (₹)', ''))}: ${fmtMoney(it.buyPrice)}</div>
              <div class="item-meta">${esc(t('lblSalesWord'))}: ${fmtMoney(it.sellPrice)}</div>
            </td>
            <td class="num"><strong>${fmtMoney(stockVal)}</strong></td>
            <td class="actions-col">
              <div class="row-actions">
                <button class="icon-btn in" type="button" data-quick-in="${esc(it.id)}">${esc(t('btnInShort'))}</button>
                <button class="icon-btn out" type="button" data-quick-out="${esc(it.id)}">${esc(t('btnOutShort'))}</button>
                <button class="icon-btn" type="button" data-view-ledger="${esc(it.id)}" title="${esc(t('navLedger'))}">📒</button>
                <button class="icon-btn" type="button" data-edit-item="${esc(it.id)}" title="Edit">✏️</button>
                <button class="icon-btn del" type="button" data-delete-item="${esc(it.id)}" title="Delete">🗑</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');

    $('stockCardsList').innerHTML = list
      .map((it) => {
        const totals = getItemTotals(it.id);
        let badgeCls = 'stock-ok';
        let rowCls = '';
        if (it.stock <= 0 && Number(it.looseStock || 0) <= 0) {
          badgeCls = 'stock-zero';
          rowCls = 'row-out';
        } else if (it.stock <= it.minStock && Number(it.looseStock || 0) === 0) {
          badgeCls = 'stock-low';
          rowCls = 'row-low';
        }

        return `
          <article class="m-card ${rowCls}">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(it.name)}</div>
                <div class="m-card-sub">
                  <span class="location-tag">${esc(it.location || 'Main Godown')}</span>
                  ${it.category ? ` · ${esc(it.category)}` : ''}${
          it.piecesPerUnit > 0 ? ` · 1 ${esc(it.unit)} = ${it.piecesPerUnit} Pcs` : ''
        }
                </div>
              </div>
              <span class="stock-badge ${badgeCls}">${esc(formatStockDisplay(it))}</span>
            </div>

            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">${esc(t('colTotalIn'))}</div>
                <div class="m-stat-val text-in">+${fmtNum(totals.totalIn)} ${esc(it.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('colTotalOut'))}</div>
                <div class="m-stat-val text-out">−${fmtNum(totals.totalOut)} ${esc(it.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('lblBuySell'))}</div>
                <div class="m-stat-val">${fmtMoney(it.buyPrice)} / ${fmtMoney(it.sellPrice)}</div>
              </div>
            </div>

            <div class="m-card-actions">
              <div class="m-card-actions-left">
                <button class="icon-btn in" type="button" data-quick-in="${esc(it.id)}">${esc(t('btnInShort'))}</button>
                <button class="icon-btn out" type="button" data-quick-out="${esc(it.id)}">${esc(t('btnOutShort'))}</button>
              </div>
              <div class="m-card-actions-right">
                <button class="icon-btn" type="button" data-view-ledger="${esc(it.id)}" title="${esc(t('navLedger'))}">📒</button>
                <button class="icon-btn" type="button" data-edit-item="${esc(it.id)}" title="Edit">✏️</button>
                <button class="icon-btn del" type="button" data-delete-item="${esc(it.id)}" title="Delete">🗑</button>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  function getFilteredLedger() {
    const q = $('ledgerSearch').value.trim();
    if ($('btnClearLedgerSearch')) $('btnClearLedgerSearch').classList.toggle('hidden', !q);
    updateFilterBadgesAndSummary();

    const { type, category: catFilter, itemId, datePreset, fromDate: customFrom, toDate: customTo, sort } =
      ledgerFilters;
    let fromDate = '';
    let toDate = '';
    if (datePreset === 'custom') {
      fromDate = customFrom;
      toDate = customTo;
    } else if (datePreset !== 'all') {
      const b = getPresetDateBounds(datePreset, 'ledger');
      fromDate = b.from;
      toDate = b.to;
    }

    const itemCatMap = new Map(state.items.map((it) => [it.id, String(it.category || 'General')]));

    const base = state.transactions.filter((tx) => {
      if (type !== 'ALL' && tx.type !== type) return false;
      if (itemId !== 'ALL' && tx.itemId !== itemId) return false;
      if (catFilter !== 'ALL') {
        const tCat = itemCatMap.get(tx.itemId) || 'General';
        if (tCat !== catFilter) return false;
      }
      if (fromDate && tx.date < fromDate) return false;
      if (toDate && tx.date > toDate) return false;
      return true;
    });

    if (q) {
      return smartAlphabetSearch(
        base,
        q,
        (tx) => tx.itemName,
        (tx) => `${tx.itemName} ${tx.party} ${tx.note} ${tx.date}`,
        sort === 'nameDesc' ? 'desc' : 'asc'
      );
    }

    const sorted = base.slice();
    if (sort === 'oldest') {
      sorted.reverse();
    } else if (sort === 'nameAsc' || sort === 'nameDesc') {
      sorted.sort((a, b) => {
        const c = String(a.itemName || '').localeCompare(String(b.itemName || ''), undefined, {
          sensitivity: 'base',
        });
        return sort === 'nameDesc' ? -c : c;
      });
    }
    return sorted;
  }

  function renderLedgerPage() {
    const rows = getFilteredLedger();
    let inQty = 0;
    let inAmt = 0;
    let outQty = 0;
    let outAmt = 0;
    for (const r of rows) {
      if (r.type === 'IN') {
        inQty += Number(r.qty || 0);
        inAmt += Number(r.total || 0);
      } else {
        outQty += Number(r.qty || 0);
        outAmt += Number(r.total || 0);
      }
    }

    $('lsCount').textContent = rows.length;
    $('lsInQty').textContent = fmtNum(inQty);
    $('lsInAmt').textContent = fmtMoney(inAmt);
    $('lsOutQty').textContent = fmtNum(outQty);
    $('lsOutAmt').textContent = fmtMoney(outAmt);

    $('ledgerEmptyState').classList.toggle('hidden', rows.length > 0);
    if (rows.length === 0) {
      $('ledgerTableBody').innerHTML = '';
      $('ledgerCardsList').innerHTML = '';
      return;
    }

    $('ledgerTableBody').innerHTML = rows
      .map((tx) => {
        const isIn = tx.type === 'IN';
        const timeStr = tx.createdAt
          ? new Date(tx.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '';
        return `
          <tr>
            <td>
              <div><strong>${esc(tx.date)}</strong></div>
              <div class="item-meta">${esc(timeStr)}</div>
            </td>
            <td>
              <span class="pill ${isIn ? 'pill-in' : 'pill-out'}">
                ${esc(isIn ? t('btnInPill') : t('btnOutPill'))}
              </span>
            </td>
            <td><strong>${esc(tx.itemName)}</strong></td>
            <td class="num ${isIn ? 'text-in' : 'text-out'}">
              <strong>${isIn ? '+' : '−'}${esc(fmtTxnQtyDisplay(tx))}</strong>
            </td>
            <td class="num">
              <div><strong>${fmtMoney(tx.total)}</strong></div>
              <div class="item-meta">@ ${fmtMoney(tx.rate)}/${esc(tx.unit)}</div>
            </td>
            <td class="num">
              <span class="pill pill-neutral">${fmtNum(tx.beforeStock)} → ${fmtNum(tx.afterStock)}</span>
            </td>
            <td>
              <div>${esc(tx.party || '—')}</div>
              ${tx.note ? `<div class="item-meta">${esc(tx.note)}</div>` : ''}
            </td>
            <td class="actions-col">
              <div class="row-actions">
                <button class="icon-btn" type="button" data-edit-txn="${esc(tx.id)}" title="Edit Entry">✏️</button>
                <button class="icon-btn del" type="button" data-delete-txn="${esc(tx.id)}">${esc(t('colUndo'))}</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');

    $('ledgerCardsList').innerHTML = rows
      .map((tx) => {
        const isIn = tx.type === 'IN';
        return `
          <article class="m-card">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(tx.itemName)}</div>
                <div class="m-card-sub">${esc(tx.date)}${tx.party ? ` · ${esc(tx.party)}` : ''}</div>
              </div>
              <span class="pill ${isIn ? 'pill-in' : 'pill-out'}">
                ${isIn ? '+' : '−'}${esc(fmtTxnQtyDisplay(tx))}
              </span>
            </div>

            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">${esc(t('lblAmount'))}</div>
                <div class="m-stat-val">${fmtMoney(tx.total)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('lblRate'))}</div>
                <div class="m-stat-val">${fmtMoney(tx.rate)}/${esc(tx.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('colBalance'))}</div>
                <div class="m-stat-val">${fmtNum(tx.beforeStock)} → ${fmtNum(tx.afterStock)}</div>
              </div>
            </div>

            <div class="m-card-actions">
              <span class="m-card-sub">${esc(tx.note || '—')}</span>
              <div class="m-card-actions-right">
                <button class="icon-btn" type="button" data-edit-txn="${esc(tx.id)}" title="Edit Entry">✏️</button>
                <button class="icon-btn del" type="button" data-delete-txn="${esc(tx.id)}">${esc(t('colUndo'))}</button>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  function getReportDateBounds() {
    if (reportFilters.datePreset === 'custom') {
      return { from: reportFilters.fromDate || '', to: reportFilters.toDate || '' };
    }
    return getPresetDateBounds(reportFilters.datePreset, 'report');
  }

  function computeReportData(catFilter = 'ALL', query = '') {
    const { from: startDate, to: endDate } = getReportDateBounds();
    const moveType = reportFilters.type || 'ALL';
    const filtered = state.items.filter(
      (it) => catFilter === 'ALL' || String(it.category || 'General') === catFilter
    );

    const catMap = new Map();
    const rows = filtered.map((it) => {
      const cat = String(it.category || 'General');
      let pInQty = 0;
      let pOutQty = 0;
      let pInAmt = 0;
      let pOutAmt = 0;

      for (const tx of state.transactions) {
        if (tx.itemId !== it.id) continue;
        if (startDate && tx.date < startDate) continue;
        if (endDate && tx.date > endDate) continue;
        if (moveType !== 'ALL' && tx.type !== moveType) continue;
        if (tx.type === 'IN') {
          pInQty += Number(tx.qty || 0);
          pInAmt += Number(tx.total || 0);
        } else {
          pOutQty += Number(tx.qty || 0);
          pOutAmt += Number(tx.total || 0);
        }
      }

      const stockVal = Number(it.stock || 0) * Number(it.buyPrice || 0);
      if (!catMap.has(cat)) {
        catMap.set(cat, { category: cat, itemCount: 0, stockValue: 0, salesAmt: 0, purchaseAmt: 0 });
      }
      const sum = catMap.get(cat);
      sum.itemCount += 1;
      sum.stockValue += stockVal;
      sum.salesAmt += pOutAmt;
      sum.purchaseAmt += pInAmt;

      let badge = `<span class="pill pill-in">${esc(t('statusOk'))}</span>`;
      if (it.stock <= 0 && Number(it.looseStock || 0) <= 0) {
        badge = `<span class="pill pill-danger">${esc(t('statusOut'))}</span>`;
      } else if (it.stock <= it.minStock && Number(it.looseStock || 0) === 0) {
        badge = `<span class="pill pill-out">${esc(t('statusLow'))}</span>`;
      }

      return { it, cat, pInQty, pOutQty, pInAmt, pOutAmt, stockVal, badge };
    });

    let orderedRows;
    if (query) {
      orderedRows = smartAlphabetSearch(
        rows,
        query,
        (r) => r.it.name,
        (r) => `${r.it.name} ${r.cat} ${r.it.location || ''} ${r.it.sku || ''}`,
        reportFilters.sort === 'nameDesc' ? 'desc' : 'asc'
      );
    } else if (reportFilters.sort === 'valueDesc') {
      orderedRows = rows.slice().sort((a, b) => b.stockVal - a.stockVal);
    } else if (reportFilters.sort === 'salesDesc') {
      orderedRows = rows.slice().sort((a, b) => b.pOutAmt - a.pOutAmt);
    } else if (reportFilters.sort === 'nameDesc') {
      orderedRows = rows.slice().sort((a, b) => b.it.name.localeCompare(a.it.name, undefined, { sensitivity: 'base' }));
    } else {
      orderedRows = rows.slice().sort((a, b) => a.it.name.localeCompare(b.it.name, undefined, { sensitivity: 'base' }));
    }

    return {
      rows: orderedRows,
      categorySummaries: [...catMap.values()].sort((a, b) => a.category.localeCompare(b.category)),
    };
  }

  function renderReportBusinessHeader() {
    const el = $('reportBusinessHeader');
    if (!el) return;
    const bp = extractCurrentBusinessProfile(currentUser);
    if (!bp || (!bp.shopName && !bp.address && !bp.city && !bp.phone)) {
      el.classList.add('hidden');
      return;
    }
    const addrParts = [bp.address, bp.city].map((s) => String(s || '').trim()).filter(Boolean);
    const contactParts = [bp.phone ? `📞 ${bp.phone}` : '', bp.businessType || '']
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    el.innerHTML = `
      <div><strong>🏪 ${esc(bp.shopName || bp.ownerName || 'My Business')}</strong></div>
      ${addrParts.length ? `<div class="report-biz-sub">📍 ${esc(addrParts.join(', '))}</div>` : ''}
      ${contactParts.length ? `<div class="report-biz-sub">${esc(contactParts.join(' · '))}</div>` : ''}
    `;
    el.classList.remove('hidden');
  }

  function renderReportPage() {
    renderReportBusinessHeader();
    updateFilterBadgesAndSummary();

    if (state.items.length === 0) {
      $('categorySummarySection').classList.add('hidden');
      $('reportTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          ${esc(t('emptyGodownDesc'))}
        </td></tr>`;
      $('reportCardsList').innerHTML = `<div class="m-empty-card">${esc(t('emptyGodownDesc'))}</div>`;
      return;
    }

    const fullSummary = computeReportData('ALL').categorySummaries;
    $('categorySummarySection').classList.remove('hidden');
    $('categorySummaryGrid').innerHTML = fullSummary
      .map(
        (s) => `
        <div class="cat-sum-item">
          <div class="cat-sum-title">
            <span>${esc(s.category)}</span>
            <span class="cat-sum-count">${s.itemCount} ${esc(t('kpiItemsCount'))}</span>
          </div>
          <div class="cat-sum-metrics">
            <div>${esc(t('kpiStockValue'))}<strong>${fmtMoney(s.stockValue)}</strong></div>
            <div>${esc(t('lblSalesWord'))}<strong>${fmtMoney(s.salesAmt)}</strong></div>
          </div>
        </div>`
      )
      .join('');

    const reportQuery = $('reportSearch') ? $('reportSearch').value.trim() : '';
    if ($('btnClearReportSearch')) $('btnClearReportSearch').classList.toggle('hidden', !reportQuery);
    const { rows: rowsData } = computeReportData(reportFilters.category, reportQuery);

    if (rowsData.length === 0) {
      $('reportTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          ${esc(t('noMatchMsg'))}
        </td></tr>`;
      $('reportCardsList').innerHTML = `<div class="m-empty-card">${esc(t('noMatchMsg'))}</div>`;
      return;
    }

    $('reportTableBody').innerHTML = rowsData
      .map(({ it, cat, pInQty, pOutQty, pInAmt, pOutAmt, badge }) => `
        <tr>
          <td><strong>${esc(it.name)}</strong><div class="item-meta">${esc(cat)}</div></td>
          <td><span class="location-tag">${esc(it.location)}</span></td>
          <td class="num text-in"><strong>+${fmtNum(pInQty)}</strong> ${esc(it.unit)}</td>
          <td class="num text-out"><strong>−${fmtNum(pOutQty)}</strong> ${esc(it.unit)}</td>
          <td class="num">${fmtMoney(pInAmt)}</td>
          <td class="num">${fmtMoney(pOutAmt)}</td>
          <td class="num"><strong>${esc(formatStockDisplay(it))}</strong></td>
          <td>${badge}</td>
        </tr>`)
      .join('');

    $('reportCardsList').innerHTML = rowsData
      .map(
        ({ it, cat, pInQty, pOutQty, pInAmt, pOutAmt, badge }) => `
          <article class="m-card">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(it.name)}</div>
                <div class="m-card-sub"><span class="location-tag">${esc(it.location)}</span> · ${esc(cat)}</div>
              </div>
              ${badge}
            </div>
            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">${esc(t('colPeriodIn'))}</div>
                <div class="m-stat-val text-in">+${fmtNum(pInQty)} ${esc(it.unit)}</div>
                <div class="m-stat-label">${fmtMoney(pInAmt)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('colPeriodOut'))}</div>
                <div class="m-stat-val text-out">−${fmtNum(pOutQty)} ${esc(it.unit)}</div>
                <div class="m-stat-label">${fmtMoney(pOutAmt)}</div>
              </div>
              <div>
                <div class="m-stat-label">${esc(t('colCurrentStock'))}</div>
                <div class="m-stat-val">${esc(formatStockDisplay(it))}</div>
              </div>
            </div>
          </article>`
      )
      .join('');
  }

  // --- Unified Filter Bottom Sheet (Stock / Ledger / Reports) ---

  function renderChipOptions(field, options, activeVal) {
    return options
      .map(
        (opt) => `
        <button type="button" class="uf-chip${activeVal === opt.value ? ' active' : ''}" data-uf-field="${esc(
          field
        )}" data-uf-val="${esc(opt.value)}">
          ${esc(opt.label)}
        </button>`
      )
      .join('');
  }

  function renderUnifiedFilterBody() {
    const bodyEl = $('unifiedFilterBody');
    if (!bodyEl) return;
    const allCats = getAllCategories();

    if (activeFilterTarget === 'ledger') {
      const sortedItems = smartAlphabetSearch(state.items, '', (i) => i.name, (i) => i.name, 'asc');
      const isCustom = draftFilters.datePreset === 'custom';
      bodyEl.innerHTML = `
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('colType'))}</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'type',
              [
                { value: 'ALL', label: t('lblAllInOut') },
                { value: 'IN', label: t('lblStockInOnly') },
                { value: 'OUT', label: t('lblStockOutOnly') },
              ],
              draftFilters.type
            )}
          </div>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('lblCategory'))}</div>
          <select class="uf-select" data-uf-select="category">
            <option value="ALL">${esc(t('lblAllCategories'))}</option>
            ${allCats
              .map(
                (c) =>
                  `<option value="${esc(c)}"${draftFilters.category === c ? ' selected' : ''}>${esc(c)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('colItem'))}</div>
          <select class="uf-select" data-uf-select="itemId">
            <option value="ALL">${esc(t('lblAllItems'))}</option>
            ${sortedItems
              .map(
                (i) =>
                  `<option value="${esc(i.id)}"${draftFilters.itemId === i.id ? ' selected' : ''}>${esc(
                    i.name
                  )}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('colDate'))}</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'datePreset',
              [
                { value: 'all', label: t('lblAllDates') },
                { value: 'today', label: t('lblToday') },
                { value: 'yesterday', label: t('lblYesterday') },
                { value: 'this_week', label: t('lblThisWeek') },
                { value: 'this_month', label: t('lblThisMonth') },
                { value: 'last_month', label: t('lblLastMonth') },
                { value: 'custom', label: t('lblCustomRange') },
              ],
              draftFilters.datePreset
            )}
          </div>
          <div class="custom-date-box${isCustom ? '' : ' hidden'}" id="ufCustomDatesBox">
            <div class="form-row">
              <div class="form-group" style="margin-bottom:0;">
                <label for="ufFromDate">From</label>
                <input type="date" id="ufFromDate" value="${esc(draftFilters.fromDate || '')}" />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label for="ufToDate">To</label>
                <input type="date" id="ufToDate" value="${esc(draftFilters.toDate || '')}" />
              </div>
            </div>
          </div>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">Sort By</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'sort',
              [
                { value: 'newest', label: t('lblNewestFirst') },
                { value: 'oldest', label: t('lblOldestFirst') },
                { value: 'nameAsc', label: t('lblNameAZ') },
                { value: 'nameDesc', label: t('lblNameZA') },
              ],
              draftFilters.sort
            )}
          </div>
        </div>
      `;
      return;
    }

    if (activeFilterTarget === 'stock') {
      bodyEl.innerHTML = `
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('lblCategory'))}</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'category',
              [{ value: 'ALL', label: t('lblAllCategories') }, ...allCats.map((c) => ({ value: c, label: c }))],
              draftFilters.category
            )}
          </div>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">${esc(t('colStatus'))}</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'status',
              [
                { value: 'ALL', label: t('lblAllStatus') },
                { value: 'OK', label: t('lblInStockOnly') },
                { value: 'LOW', label: t('statusLow') },
                { value: 'OUT', label: t('statusOut') },
              ],
              draftFilters.status
            )}
          </div>
        </div>
        <div class="uf-section">
          <div class="uf-section-label">Sort By</div>
          <div class="uf-chip-grid">
            ${renderChipOptions(
              'sort',
              [
                { value: 'nameAsc', label: t('lblNameAZ') },
                { value: 'nameDesc', label: t('lblNameZA') },
                { value: 'stockAsc', label: t('lblStockLowHigh') },
                { value: 'stockDesc', label: t('lblStockHighLow') },
              ],
              draftFilters.sort
            )}
          </div>
        </div>
      `;
      return;
    }

    // report target
    const isCustom = draftFilters.datePreset === 'custom';
    bodyEl.innerHTML = `
      <div class="uf-section">
        <div class="uf-section-label">${esc(t('colDate'))}</div>
        <div class="uf-chip-grid">
          ${renderChipOptions(
            'datePreset',
            [
              { value: 'today', label: t('lblToday') },
              { value: 'yesterday', label: t('lblYesterday') },
              { value: '7days', label: t('period7Days') },
              { value: 'this_month', label: t('lblThisMonth') },
              { value: 'last_month', label: t('lblLastMonth') },
              { value: 'all', label: t('periodAll') },
              { value: 'custom', label: t('lblCustomRange') },
            ],
            draftFilters.datePreset
          )}
        </div>
        <div class="custom-date-box${isCustom ? '' : ' hidden'}" id="ufCustomDatesBox">
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="ufFromDate">From</label>
              <input type="date" id="ufFromDate" value="${esc(draftFilters.fromDate || '')}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="ufToDate">To</label>
              <input type="date" id="ufToDate" value="${esc(draftFilters.toDate || '')}" />
            </div>
          </div>
        </div>
      </div>
      <div class="uf-section">
        <div class="uf-section-label">${esc(t('lblCategory'))}</div>
        <div class="uf-chip-grid">
          ${renderChipOptions(
            'category',
            [{ value: 'ALL', label: t('lblAllCategories') }, ...allCats.map((c) => ({ value: c, label: c }))],
            draftFilters.category
          )}
        </div>
      </div>
      <div class="uf-section">
        <div class="uf-section-label">${esc(t('colType'))}</div>
        <div class="uf-chip-grid">
          ${renderChipOptions(
            'type',
            [
              { value: 'ALL', label: t('lblAllInOut') },
              { value: 'IN', label: t('lblStockInOnly') },
              { value: 'OUT', label: t('lblStockOutOnly') },
            ],
            draftFilters.type
          )}
        </div>
      </div>
      <div class="uf-section">
        <div class="uf-section-label">Sort By</div>
        <div class="uf-chip-grid">
          ${renderChipOptions(
            'sort',
            [
              { value: 'nameAsc', label: t('lblNameAZ') },
              { value: 'nameDesc', label: t('lblNameZA') },
              { value: 'valueDesc', label: t('lblHighValue') },
              { value: 'salesDesc', label: t('lblHighSales') },
            ],
            draftFilters.sort
          )}
        </div>
      </div>
    `;
  }

  function openUnifiedFilterSheet(target) {
    activeFilterTarget = target;
    if (target === 'stock') draftFilters = { ...stockFilters };
    else if (target === 'ledger') draftFilters = { ...ledgerFilters };
    else draftFilters = { ...reportFilters };

    $('unifiedFilterTitle').textContent = t('filtersTitle');
    renderUnifiedFilterBody();
    $('unifiedFilterSheet').classList.remove('hidden');
  }

  function closeUnifiedFilterSheet() {
    $('unifiedFilterSheet').classList.add('hidden');
  }

  function resetTargetFilters(target, shouldRender = true) {
    if (target === 'stock') {
      stockFilters.category = 'ALL';
      stockFilters.status = 'ALL';
      stockFilters.sort = 'nameAsc';
      if (shouldRender) renderStockPage();
    } else if (target === 'ledger') {
      ledgerFilters.type = 'ALL';
      ledgerFilters.category = 'ALL';
      ledgerFilters.itemId = 'ALL';
      ledgerFilters.datePreset = 'all';
      ledgerFilters.fromDate = '';
      ledgerFilters.toDate = '';
      ledgerFilters.sort = 'newest';
      if (shouldRender) renderLedgerPage();
    } else {
      reportFilters.datePreset = 'today';
      reportFilters.fromDate = '';
      reportFilters.toDate = '';
      reportFilters.category = 'ALL';
      reportFilters.type = 'ALL';
      reportFilters.sort = 'nameAsc';
      if (shouldRender) renderReportPage();
    }
  }

  function applyUnifiedFilters() {
    if (draftFilters.datePreset === 'custom') {
      const f = $('ufFromDate')?.value || '';
      const to = $('ufToDate')?.value || '';
      draftFilters.fromDate = f && to && f > to ? to : f;
      draftFilters.toDate = f && to && f > to ? f : to;
    }

    if (activeFilterTarget === 'stock') {
      Object.assign(stockFilters, draftFilters);
      closeUnifiedFilterSheet();
      renderStockPage();
    } else if (activeFilterTarget === 'ledger') {
      Object.assign(ledgerFilters, draftFilters);
      closeUnifiedFilterSheet();
      renderLedgerPage();
    } else {
      Object.assign(reportFilters, draftFilters);
      closeUnifiedFilterSheet();
      renderReportPage();
    }
  }

  function renderAll() {
    applyLanguage(false);
    renderHome();
    populateFilters();
    renderStockPage();
    renderLedgerPage();
    renderReportPage();
  }

  // --- Dedicated Full-Screen Action Pages ---

  function setTxnType(type) {
    txnModalType = type;
    const isIn = type === 'IN';
    $('switchIn').className = `type-btn${isIn ? ' active-in' : ''}`;
    $('switchOut').className = `type-btn${!isIn ? ' active-out' : ''}`;
    if ($('txnScanBanner')) $('txnScanBanner').classList.toggle('hidden', !isIn);
    $('txnModalTitle').textContent = t(isIn ? 'btnStockIn' : 'btnStockOut');
    $('txnPartyLabel').textContent = t('lblSupplier');
    $('txnParty').placeholder = isIn ? 'e.g. ITC Distributor' : 'e.g. Sharma Stores / Cash';
    $('txnSubmitBtn').className = `btn ${isIn ? 'btn-in' : 'btn-out'}`;
    $('txnSubmitBtn').textContent = isIn ? t('btnInPill') : t('btnOutPill');
    updateTxnItemDetails();
  }

  function renderTxnItemOptions(preserveId = '') {
    const select = $('txnItem');
    const q = $('txnItemSearch') ? $('txnItemSearch').value.trim() : '';
    if ($('btnClearTxnItemSearch')) $('btnClearTxnItemSearch').classList.toggle('hidden', !q);
    const items = smartAlphabetSearch(
      state.items,
      q,
      (it) => it.name,
      (it) => `${it.name} ${it.sku || ''} ${it.category || ''} ${it.location || ''}`,
      'asc'
    );
    if (!items.length) {
      select.innerHTML = `<option value="">${esc(t('noMatchMsg'))}</option>`;
      updateTxnItemDetails();
      return;
    }
    const prev = preserveId || select.value;
    select.innerHTML = items
      .map(
        (i) =>
          `<option value="${esc(i.id)}">${esc(i.name)} (${esc(formatStockDisplay(i))})</option>`
      )
      .join('');
    if (prev && items.some((i) => i.id === prev) && !q) {
      select.value = prev;
    } else {
      select.value = items[0].id;
    }
    updateTxnItemDetails();
  }

  function updateTxnItemDetails() {
    const itemId = $('txnItem').value;
    const item = state.items.find((i) => i.id === itemId);
    const looseGroup = $('txnLooseGroup');
    if (!item) {
      $('txnItemHint').textContent = '';
      $('txnUnitLabel').textContent = '';
      $('txnPreviewText').textContent = '—';
      if (looseGroup) looseGroup.classList.add('hidden');
      if ($('txnPerPcsHint')) {
        $('txnPerPcsHint').textContent = '';
        $('txnPerPcsHint').classList.add('hidden');
      }
      return;
    }

    const bulk = isBulkUnit(item.unit);
    if (looseGroup) {
      looseGroup.classList.toggle('hidden', !bulk);
      if (!bulk && $('txnLooseQty')) $('txnLooseQty').value = '';
    }

    $('txnUnitLabel').textContent = `(${item.unit}${bulk ? ' + Loose Pcs' : ''})`;
    const packInfo = item.piecesPerUnit > 0 ? ` · 1 ${item.unit} = ${item.piecesPerUnit} Pcs` : '';
    const stockLbl = currentLang === 'english' ? 'Current Stock' : currentLang === 'hindi' ? 'मौजूदा स्टॉक' : currentLang === 'punjabi' ? 'ਮੌਜੂਦਾ ਸਟਾਕ' : 'Godown mein abhi';
    const locLbl = t('colLocation');
    $('txnItemHint').textContent = `${stockLbl}: ${formatStockDisplay(item)}${packInfo} | ${locLbl}: ${item.location}`;
    const defaultRate = txnModalType === 'IN' ? item.buyPrice : item.sellPrice;
    if ($('txnRate').dataset.autoSet !== 'manual') {
      $('txnRate').value = defaultRate || '';
    }
    updateTxnPreview();
  }

  function updateTxnPreview() {
    const item = state.items.find((i) => i.id === $('txnItem').value);
    const mainQty = Number($('txnQty').value || 0);
    const loosePcs =
      item && isBulkUnit(item.unit) && $('txnLooseQty')
        ? Math.max(0, Math.round(Number($('txnLooseQty').value || 0)))
        : 0;
    const box = $('txnPreviewBox');
    box.classList.remove('invalid');

    const hintEl = $('txnPerPcsHint');
    if (!item) {
      $('txnPreviewText').textContent = '—';
      if (hintEl) {
        hintEl.textContent = '';
        hintEl.classList.add('hidden');
      }
      return;
    }
    if ((!mainQty || mainQty <= 0) && loosePcs <= 0) {
      $('txnPreviewText').textContent = formatStockDisplay(item);
      if (hintEl) {
        const rate = Number($('txnRate').value || 0);
        if (isBulkUnit(item.unit) && Number(item.piecesPerUnit) >= 1 && rate > 0) {
          const perPcs = computePerPcsRate(rate, item.piecesPerUnit);
          hintEl.textContent = `1 ${normalizeUnit(item.unit)} = ${item.piecesPerUnit} Pcs → Per Pcs Rate: ${fmtMoney(perPcs)}/Pcs`;
          hintEl.classList.remove('hidden');
        } else {
          hintEl.textContent = '';
          hintEl.classList.add('hidden');
        }
      }
      return;
    }
    try {
      const sim = recordTransactionInState(
        { items: [item], transactions: [] },
        {
          itemId: item.id,
          type: txnModalType,
          qty: mainQty,
          loosePcs,
          rate: $('txnRate').value === '' ? undefined : Number($('txnRate').value),
        }
      );
      const rate = Number($('txnRate').value || 0);
      const amtStr = rate > 0 ? ` (${fmtMoney(sim.transaction.total)})` : '';
      $('txnPreviewText').textContent = `${formatStockDisplay(item)} → ${formatStockDisplay(sim.item)}${amtStr}`;
      if (hintEl) {
        if (isBulkUnit(item.unit) && Number(item.piecesPerUnit) >= 1 && rate > 0) {
          const unitLbl = normalizeUnit(item.unit);
          const perPcs = computePerPcsRate(rate, item.piecesPerUnit);
          const loosePart = loosePcs > 0 ? ` + ${loosePcs} Pcs × ${fmtMoney(perPcs)}` : '';
          hintEl.textContent = `1 ${unitLbl} = ${item.piecesPerUnit} Pcs → Per Pcs Rate: ${fmtMoney(perPcs)}/Pcs${loosePart ? ` | ${mainQty} ${unitLbl}${loosePart} = ${fmtMoney(sim.transaction.total)}` : ''}`;
          hintEl.classList.remove('hidden');
        } else {
          hintEl.textContent = '';
          hintEl.classList.add('hidden');
        }
      }
    } catch (err) {
      box.classList.add('invalid');
      $('txnPreviewText').textContent = err.message;
      if (hintEl) {
        hintEl.textContent = '';
        hintEl.classList.add('hidden');
      }
    }
  }

  function openTxnPage(type = 'IN', preselectItemId = '') {
    if (state.items.length === 0) {
      showToast('Pehle kam se kam ek item add karein!', true);
      openItemPage();
      return;
    }

    $('txnForm').reset();
    if ($('txnItemSearch')) $('txnItemSearch').value = '';
    if ($('txnLooseQty')) $('txnLooseQty').value = '';
    $('txnDate').value = todayStr();
    $('txnRate').dataset.autoSet = 'auto';
    $('txnError').classList.add('hidden');

    renderTxnItemOptions(preselectItemId);
    setTxnType(type);
    openFullPage('txnPage');
    setTimeout(() => $('txnQty').focus(), 40);
  }

  function populateItemCategorySelect() {
    const sel = $('itemCategorySelect');
    const cats = getAllCategories();
    sel.innerHTML =
      cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('') +
      '<option value="__custom__">+ Custom Category...</option>';
  }

  function syncCategoryInputs(categoryVal) {
    populateItemCategorySelect();
    const sel = $('itemCategorySelect');
    const customInput = $('itemCategoryCustom');
    const clean = String(categoryVal || 'General').trim() || 'General';
    const match = getAllCategories().find((c) => c.toLowerCase() === clean.toLowerCase());
    if (match) {
      sel.value = match;
      customInput.classList.add('hidden');
      customInput.value = '';
    } else {
      sel.value = '__custom__';
      customInput.classList.remove('hidden');
      customInput.value = clean;
    }
  }

  function updateItemPerPcsRatesHint() {
    const hintEl = $('itemPerPcsRateHint');
    if (!hintEl) return;
    const unit = normalizeUnit($('itemUnit').value);
    const bulk = isBulkUnit(unit);
    const pack = Number($('itemPackSize') ? $('itemPackSize').value || 0 : 0);
    const buy = Number($('itemBuyPrice').value || 0);
    const sell = Number($('itemSellPrice').value || 0);

    if (!bulk || pack < 1 || (buy <= 0 && sell <= 0)) {
      hintEl.textContent = '';
      hintEl.classList.add('hidden');
      return;
    }

    const parts = [];
    if (buy > 0) {
      parts.push(`Per Pcs Purchase Rate: ${fmtMoney(computePerPcsRate(buy, pack))}/Pcs`);
    }
    if (sell > 0) {
      parts.push(`Per Pcs Selling Rate: ${fmtMoney(computePerPcsRate(sell, pack))}/Pcs`);
    }
    hintEl.textContent = `1 ${unit} = ${pack} Pcs → ${parts.join(' · ')}`;
    hintEl.classList.remove('hidden');
  }

  function updateItemPackFieldsVisibility() {
    const unit = $('itemUnit').value;
    const bulk = isBulkUnit(unit);
    const packGroup = $('itemPackSizeGroup');
    const packLabel = $('itemPackSizeLabel');
    const looseOpenGroup = $('itemOpeningLooseGroup');

    if (packGroup) {
      packGroup.classList.toggle('hidden', !bulk);
      if (packLabel) {
        packLabel.textContent =
          currentLang === 'english'
            ? `How many Pcs in 1 ${unit}? (Optional)`
            : currentLang === 'hindi'
            ? `1 ${unit} में कितने पीस हैं? (वैकल्पिक)`
            : currentLang === 'punjabi'
            ? `1 ${unit} ਵਿੱਚ ਕਿੰਨੇ ਪੀਸ ਹਨ? (ਵਿਕਲਪਿਕ)`
            : `1 ${unit} mein kitne Pcs hain? (Optional)`;
      }
      if (!bulk && $('itemPackSize')) $('itemPackSize').value = '';
    }
    if (looseOpenGroup) {
      looseOpenGroup.classList.toggle('hidden', !bulk);
      if (!bulk && $('itemOpeningLoosePcs')) $('itemOpeningLoosePcs').value = '';
    }
    updateItemPerPcsRatesHint();
  }

  function openItemPage(item = null) {
    $('itemForm').reset();
    $('itemError').classList.add('hidden');
    if (item) {
      $('editItemId').value = item.id;
      $('itemModalTitle').textContent =
        currentLang === 'english'
          ? `Edit Item: ${item.name}`
          : currentLang === 'hindi'
          ? `आइटम बदलें: ${item.name}`
          : currentLang === 'punjabi'
          ? `ਆਈਟਮ ਬਦਲੋ: ${item.name}`
          : `Edit Item: ${item.name}`;
      $('itemSubmitBtn').textContent =
        currentLang === 'english'
          ? 'Update Item'
          : currentLang === 'hindi'
          ? 'अपडेट करें'
          : currentLang === 'punjabi'
          ? 'ਅਪਡੇਟ ਕਰੋ'
          : 'Update Item';
      $('itemName').value = item.name;
      const normUnit = normalizeUnit(item.unit || 'Pcs');
      $('itemUnit').value = normUnit;
      syncCategoryInputs(item.category || 'General');
      if ($('itemPackSize')) $('itemPackSize').value = item.piecesPerUnit > 0 ? item.piecesPerUnit : '';
      $('itemMinStock').value = item.minStock > 0 ? item.minStock : '';
      $('itemBuyPrice').value = item.buyPrice > 0 ? item.buyPrice : '';
      $('itemSellPrice').value = item.sellPrice > 0 ? item.sellPrice : '';
      $('itemLocation').value = item.location || 'Main Godown';
      $('itemSku').value = item.sku || '';
      $('openingStockGroup').classList.remove('hidden');
      if ($('lblItemStockQty')) {
        $('lblItemStockQty').textContent =
          currentLang === 'english'
            ? `Current Stock Quantity (${normUnit})`
            : currentLang === 'hindi'
            ? `मौजूदा स्टॉक मात्रा (${normUnit})`
            : currentLang === 'punjabi'
            ? `ਮੌਜੂਦਾ ਸਟਾਕ ਮਾਤਰਾ (${normUnit})`
            : `Current Stock Quantity (${normUnit})`;
      }
      $('itemOpeningStock').value =
        isBulkUnit(normUnit) && Number(item.piecesPerUnit) >= 1
          ? Math.floor(
              Math.max(
                0,
                Math.round(Number(item.stock || 0) * Number(item.piecesPerUnit) + Number(item.looseStock || 0))
              ) / Number(item.piecesPerUnit)
            )
          : Number.isFinite(Number(item.stock))
          ? Number(item.stock)
          : 0;
      if ($('itemOpeningLoosePcs')) {
        if (isBulkUnit(normUnit) && Number(item.piecesPerUnit) >= 1) {
          const rem =
            Math.max(
              0,
              Math.round(Number(item.stock || 0) * Number(item.piecesPerUnit) + Number(item.looseStock || 0))
            ) % Number(item.piecesPerUnit);
          $('itemOpeningLoosePcs').value = rem > 0 ? rem : '';
        } else {
          $('itemOpeningLoosePcs').value = Number(item.looseStock || 0) > 0 ? Math.round(Number(item.looseStock)) : '';
        }
      }
    } else {
      $('editItemId').value = '';
      $('itemModalTitle').textContent = t('btnNewItem');
      $('itemSubmitBtn').textContent =
        currentLang === 'english'
          ? 'Save Item'
          : currentLang === 'hindi'
          ? 'आइटम सेव करें'
          : currentLang === 'punjabi'
          ? 'ਆਈਟਮ ਸੇਵ ਕਰੋ'
          : 'Save Item';
      $('itemUnit').value = 'Case';
      syncCategoryInputs('Kirana / Grains');
      if ($('itemPackSize')) $('itemPackSize').value = '';
      if ($('itemOpeningLoosePcs')) $('itemOpeningLoosePcs').value = '';
      $('itemMinStock').value = '';
      $('itemOpeningStock').value = '';
      $('itemBuyPrice').value = '';
      $('itemSellPrice').value = '';
      $('itemLocation').value = 'Main Godown';
      $('openingStockGroup').classList.remove('hidden');
      if ($('lblItemStockQty')) {
        $('lblItemStockQty').textContent =
          currentLang === 'english'
            ? 'Opening Stock'
            : currentLang === 'hindi'
            ? 'शुरुआती स्टॉक'
            : currentLang === 'punjabi'
            ? 'ਸ਼ੁਰੂਆਤੀ ਸਟਾਕ'
            : 'Shuruati Stock (Opening)';
      }
    }
    updateItemPackFieldsVisibility();
    openFullPage('itemPage');
    setTimeout(() => $('itemName').focus(), 40);
  }

  // --- AI Bill Scan Logic ---

  function openScanBillPage() {
    closeFullPage('txnPage');
    closeMoreSheet();
    $('scanError').classList.add('hidden');
    $('scanResultsSection').classList.add('hidden');
    $('scanImagePreviewWrap').classList.add('hidden');
    scanDraftRows = [];
    scanPrintedGrandTotal = 0;
    const matchCard = $('scanInvoiceMatchCard');
    if (matchCard) matchCard.classList.add('hidden');
    openFullPage('scanBillPage');
  }

  function readFileAsCompressedDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Image read nahi ho payi.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve({ dataUrl: String(reader.result), mimeType: file.type || 'image/jpeg' });
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          resolve({ dataUrl, mimeType: 'image/jpeg' });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function fmtScanCurrency(val) {
    const num = Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function resolveScanRowPackSize(row) {
    const rowPack = Number(row?.piecesPerUnit || 0);
    if (Number.isFinite(rowPack) && rowPack >= 1) return Math.round(rowPack);
    const matched = state.items.find(
      (it) => it.name.trim().toLowerCase() === String(row?.itemName || '').trim().toLowerCase()
    );
    return matched && Number(matched.piecesPerUnit) >= 1 ? Math.round(Number(matched.piecesPerUnit)) : 0;
  }

  function computeScanRowTotal(row) {
    const qty = Number(row?.quantity || 0);
    const unit = normalizeUnit(row?.unit || 'Pcs');
    const loose = isBulkUnit(unit) ? Math.max(0, Math.round(Number(row?.loosePcs || 0))) : 0;
    const rate = Number(row?.purchaseRate || 0);
    const pack = isBulkUnit(unit) ? resolveScanRowPackSize(row) : 0;
    return computeBulkAndLooseTotal(qty, loose, rate, pack);
  }

  function buildScanCalcPillInfo(row) {
    const qty = Number(row?.quantity || 0);
    const unit = normalizeUnit(row?.unit || 'Pcs');
    const bulk = isBulkUnit(unit);
    const loose = bulk ? Math.max(0, Math.round(Number(row?.loosePcs || 0))) : 0;
    const pack = bulk ? resolveScanRowPackSize(row) : 0;
    const rate = Number(row?.purchaseRate || 0);

    if (bulk && loose > 0 && rate > 0) {
      if (pack >= 1) {
        const perPcs = computePerPcsRate(rate, pack);
        const total = computeScanRowTotal(row);
        return {
          cls: 'scan-calc-pill gst',
          text: `1 ${unit} = ${pack} Pcs (Per Pcs: ${fmtScanCurrency(perPcs)}) · ${fmtNum(qty)} ${unit} + ${loose} Pcs = ${fmtScanCurrency(total)}`,
        };
      }
      return {
        cls: 'scan-calc-pill',
        text: `${fmtNum(qty)} ${unit} + ${loose} Pcs (1 ${unit} Pcs/pack set karein for loose rate)`,
      };
    }

    if (!row?.manualEdited) {
      if (row?.calcMode === 'pre_tax_plus_gst' && Number(row?.preTaxRate || 0) > 0) {
        const taxPct = Number(row?.totalTaxPercent || 0);
        return {
          cls: 'scan-calc-pill gst',
          text: `Basic: ${fmtScanCurrency(row.preTaxRate)} + GST ${fmtNum(taxPct)}% = Net ${fmtScanCurrency(rate)}`,
        };
      }
      if (Number(row?.rowAmount || 0) > 0 && qty > 0) {
        if (
          qty === 1 &&
          (Number(row?.discountPercent || 0) > 0 || Number(row?.totalTaxPercent || 0) > 0)
        ) {
          return {
            cls: 'scan-calc-pill',
            text: `Net Inclusive Rate: ${fmtScanCurrency(rate)}`,
          };
        }
        return {
          cls: 'scan-calc-pill',
          text: `Bill Amt: ${fmtScanCurrency(row.rowAmount)} ÷ ${fmtNum(qty)} = Net ${fmtScanCurrency(rate)}`,
        };
      }
    }
    if ((qty > 0 || loose > 0) && rate > 0) {
      const total = computeScanRowTotal(row);
      if (bulk && pack >= 1) {
        const perPcs = computePerPcsRate(rate, pack);
        return {
          cls: 'scan-calc-pill',
          text: `Per Pcs: ${fmtScanCurrency(perPcs)} · Line Total: ${fmtScanCurrency(total)}`,
        };
      }
      return {
        cls: 'scan-calc-pill',
        text: `Line Total: ${fmtNum(qty)} × ${fmtScanCurrency(rate)} = ${fmtScanCurrency(total)}`,
      };
    }
    return { cls: 'scan-calc-pill hidden', text: '' };
  }

  function renderScanInvoiceMatchCard() {
    const card = $('scanInvoiceMatchCard');
    const appTotalEl = $('scanAppCalculatedTotal');
    const billTotalEl = $('scanBillGrandTotal');
    const statusEl = $('scanMatchStatusBadge');
    if (!card || !appTotalEl || !billTotalEl || !statusEl) return;

    if (scanDraftRows.length === 0) {
      card.classList.add('hidden');
      return;
    }

    const appTotal =
      Math.round(
        scanDraftRows
          .filter((r) => r.selected && (Number(r.quantity) > 0 || Number(r.loosePcs) > 0))
          .reduce((sum, r) => sum + computeScanRowTotal(r), 0) * 100
      ) / 100;

    appTotalEl.textContent = fmtScanCurrency(appTotal);
    card.classList.remove('hidden', 'matched', 'mismatch');
    statusEl.classList.remove('matched', 'mismatch', 'neutral');

    if (scanPrintedGrandTotal > 0) {
      billTotalEl.textContent = fmtScanCurrency(scanPrintedGrandTotal);
      const diff = Math.abs(appTotal - scanPrintedGrandTotal);
      if (diff <= 5) {
        card.classList.add('matched');
        statusEl.classList.add('matched');
        statusEl.textContent =
          diff >= 0.01 ? `✓ Matched (Round-off ${fmtScanCurrency(diff)})` : '✓ Matched';
      } else {
        card.classList.add('mismatch');
        statusEl.classList.add('mismatch');
        statusEl.textContent = `⚠️ Diff: ${fmtScanCurrency(diff)}`;
      }
    } else {
      billTotalEl.textContent = '—';
      statusEl.classList.add('neutral');
      statusEl.textContent = 'Bill Grand Total not printed';
    }
  }

  function renderScanRows() {
    const listEl = $('scanItemsList');
    if (scanDraftRows.length === 0) {
      listEl.innerHTML = `<div class="m-empty-card">Koi item nahi hai. "+ Add Row" se manually add karein ya nayi photo scan karein.</div>`;
      renderScanInvoiceMatchCard();
      return;
    }

    listEl.innerHTML = scanDraftRows
      .map((row, idx) => {
        const matched = state.items.find(
          (it) => it.name.trim().toLowerCase() === row.itemName.trim().toLowerCase()
        );
        const allCats = normalizeCategoriesList([...getAllCategories(), row.category && row.category !== '__custom__' ? row.category : 'General']);
        const isCustomCat = row.category === '__custom__';
        const rowUnit = normalizeUnit(row.unit || 'Pcs');
        const showLoose = isBulkUnit(rowUnit);
        const pill = buildScanCalcPillInfo(row);
        return `
          <div class="scan-row-card" data-scan-idx="${idx}">
            <div class="scan-row-top">
              <label class="scan-row-check">
                <input type="checkbox" data-scan-field="selected" ${row.selected ? 'checked' : ''} />
                <span>Item #${idx + 1}</span>
                <span class="scan-match-badge ${matched ? 'existing' : 'new-item'}">
                  ${matched ? 'Existing Stock' : 'New Item (Auto-Create)'}
                </span>
              </label>
              <button type="button" class="icon-btn del" data-remove-scan="${idx}" title="Remove">✕</button>
            </div>
            <div class="scan-row-fields">
              <input class="scan-field-name" type="text" data-scan-field="itemName" value="${esc(row.itemName)}" placeholder="Item Name" />
              <div class="scan-cat-cell">
                <select data-scan-field="category">
                  ${allCats
                    .map((c) => `<option value="${esc(c)}"${!isCustomCat && c === (row.category || 'General') ? ' selected' : ''}>${esc(c)}</option>`)
                    .join('')}
                  <option value="__custom__"${isCustomCat ? ' selected' : ''}>+ Custom Category...</option>
                </select>
                ${
                  isCustomCat
                    ? `<input type="text" class="scan-custom-cat-input" data-scan-field="customCategory" value="${esc(row.customCategory || '')}" placeholder="Nayi category likhein..." />`
                    : ''
                }
              </div>
              <div class="qty-loose-row scan-qty-cell">
                <input type="number" step="any" min="0" data-scan-field="quantity" value="${esc(row.quantity)}" placeholder="Qty" />
                ${
                  showLoose
                    ? `<div class="loose-pcs-wrap scan-loose-wrap">
                        <span class="loose-plus-sign">+</span>
                        <input type="number" step="1" min="0" data-scan-field="loosePcs" value="${esc(row.loosePcs || '')}" placeholder="Pcs" />
                        <input type="number" step="1" min="1" data-scan-field="piecesPerUnit" value="${esc(row.piecesPerUnit || matched?.piecesPerUnit || '')}" placeholder="1 ${esc(rowUnit)}=Pcs" title="1 ${esc(rowUnit)} mein Pcs" style="max-width:74px;" />
                      </div>`
                    : ''
                }
              </div>
              <select data-scan-field="unit">
                ${VALID_UNITS.map((u) => `<option value="${esc(u)}"${u === rowUnit ? ' selected' : ''}>${esc(u)}</option>`).join('')}
              </select>
              <input type="number" step="any" min="0" data-scan-field="purchaseRate" value="${esc(row.purchaseRate)}" placeholder="Rate ₹" />
            </div>
            <div class="${pill.cls}" data-scan-pill="${idx}">${esc(pill.text)}</div>
          </div>`;
      })
      .join('');
    renderScanInvoiceMatchCard();
  }

  async function handleBillImageUpload(file) {
    if (!file) return;
    $('scanError').classList.add('hidden');
    $('scanResultsSection').classList.add('hidden');
    $('scanImagePreviewWrap').classList.remove('hidden');
    $('scanStatusText').textContent = '🔄 Photo compress karke AI se bill padha ja raha hai...';

    try {
      const { dataUrl, mimeType } = await readFileAsCompressedDataUrl(file);
      $('scanImagePreview').src = dataUrl;

      const res = await fetch('/api/scan-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Bill scan fail hua.');
      }

      $('scanSupplierInput').value = json.supplierName || '';
      $('scanBillNoInput').value = json.billNumber ? `Bill #${json.billNumber}` : '';

      const items = Array.isArray(json.items) ? json.items : [];
      scanPrintedGrandTotal = Number(json.printedGrandTotal || 0);
      scanDraftRows = items.map((it) => ({
        selected: true,
        itemName: it.itemName || '',
        category: it.category || 'General',
        customCategory: '',
        quantity: it.quantity || 1,
        loosePcs: 0,
        unit: normalizeUnit(it.unit || 'Pcs'),
        purchaseRate: it.purchaseRate || 0,
        listedRate: Number(it.listedRate || 0),
        discountPercent: Number(it.discountPercent || 0),
        totalTaxPercent: Number(it.totalTaxPercent || 0),
        preTaxRate: Number(it.preTaxRate || 0),
        rowAmount: Number(it.rowAmount || 0),
        calcMode: it.calcMode || 'net_rate',
        manualEdited: false,
      }));

      $('scanStatusText').textContent =
        items.length > 0
          ? `✓ ${items.length} items bill se extract ho gaye!`
          : 'Koi item detect nahi hua. Niche "+ Add Row" se add karein.';
      $('scanResultsSection').classList.remove('hidden');
      renderScanRows();
    } catch (err) {
      $('scanStatusText').textContent = '⚠️ Scan fail hua';
      $('scanError').textContent = err.message || 'Bill scan nahi ho paya.';
      $('scanError').classList.remove('hidden');
    }
  }

  function confirmScanItemsToStock() {
    const checked = scanDraftRows.filter(
      (r) => r.selected && r.itemName.trim() && (Number(r.quantity) > 0 || Number(r.loosePcs) > 0)
    );
    if (checked.length === 0) {
      showToast('Kam se kam 1 valid item select karein!', true);
      return;
    }

    const party = $('scanSupplierInput').value.trim();
    const note = $('scanBillNoInput').value.trim() || 'AI Bill Scan';
    const date = todayStr();
    let workingState = normalizeState(state);
    let createdCount = 0;

    try {
      for (const row of checked) {
        const cleanName = row.itemName.trim();
        const qty = Number(row.quantity || 0);
        const loosePcs = isBulkUnit(row.unit) ? Math.max(0, Math.round(Number(row.loosePcs || 0))) : 0;
        const rate = Number(row.purchaseRate || 0);
        const resolvedCat =
          row.category === '__custom__'
            ? String(row.customCategory || '').trim() || 'General'
            : String(row.category || 'General').trim() || 'General';
        saveCustomCategory(resolvedCat, false);

        let targetItem = workingState.items.find(
          (it) => it.name.trim().toLowerCase() === cleanName.toLowerCase()
        );

        if (!targetItem) {
          const rowPack = isBulkUnit(row.unit) ? resolveScanRowPackSize(row) : 0;
          const added = addItemToState(workingState, {
            name: cleanName,
            unit: normalizeUnit(row.unit || 'Pcs'),
            piecesPerUnit: rowPack,
            category: resolvedCat,
            openingStock: 0,
            buyPrice: rate,
            sellPrice: rate > 0 ? Math.round(rate * 1.1 * 100) / 100 : 0,
          });
          workingState = added.state;
          targetItem = added.item;
          createdCount += 1;
        } else if (isBulkUnit(targetItem.unit) && (!targetItem.piecesPerUnit || targetItem.piecesPerUnit < 1)) {
          const rowPack = resolveScanRowPackSize(row);
          if (rowPack >= 1) {
            const upd = updateItemInState(workingState, targetItem.id, { piecesPerUnit: rowPack });
            workingState = upd.state;
            targetItem = upd.item;
          }
        }

        const txnRes = recordTransactionInState(workingState, {
          itemId: targetItem.id,
          type: 'IN',
          qty,
          loosePcs,
          rate,
          date,
          party,
          note,
        });
        workingState = txnRes.state;
      }

      workingState.customCategories = normalizeCategoriesList([
        ...loadSavedCustomCategories(),
        ...(workingState.customCategories || []),
      ]);
      closeFullPage('scanBillPage');
      commitStateMutation(workingState);
      if (currentUser) syncCustomerToBackend(currentUser);
      showToast(
        `✓ ${checked.length} items Stock In mein add ho gaye${createdCount ? ` (${createdCount} new items created)` : ''}!`
      );
    } catch (err) {
      showToast(err.message || 'Stock add karne mein error aaya.', true);
    }
  }

  function updateEditTxnPreview() {
    const txnId = $('editTxnId') ? $('editTxnId').value : '';
    const txn = state.transactions.find((t) => t.id === txnId);
    const item = txn ? state.items.find((it) => it.id === txn.itemId) : null;
    const previewBox = $('editTxnPreviewBox');
    const previewText = $('editTxnPreviewText');
    const perPcsHint = $('editTxnPerPcsHint');
    if (!txn || !item || !previewBox || !previewText) return;

    previewBox.classList.remove('invalid');
    const mainQty = Number($('editTxnQty').value || 0);
    const loosePcs =
      isBulkUnit(item.unit) && $('editTxnLooseQty')
        ? Math.max(0, Math.round(Number($('editTxnLooseQty').value || 0)))
        : 0;
    const rate = $('editTxnRate').value === '' ? 0 : Number($('editTxnRate').value);

    try {
      const sim = editTransactionInState(state, txn.id, {
        qty: mainQty,
        loosePcs,
        rate,
        date: $('editTxnDate').value,
        party: $('editTxnParty').value,
        note: $('editTxnNote').value,
      });
      previewText.textContent = `${fmtMoney(sim.transaction.total)} · Stock: ${formatStockDisplay(sim.item)}`;
      if (perPcsHint) {
        if (isBulkUnit(item.unit) && Number(item.piecesPerUnit) >= 1 && rate > 0) {
          const unitLbl = normalizeUnit(item.unit);
          const perPcs = computePerPcsRate(rate, item.piecesPerUnit);
          perPcsHint.textContent = `1 ${unitLbl} = ${item.piecesPerUnit} Pcs → Per Pcs Rate: ${fmtMoney(perPcs)}/Pcs`;
          perPcsHint.classList.remove('hidden');
        } else {
          perPcsHint.textContent = '';
          perPcsHint.classList.add('hidden');
        }
      }
    } catch (err) {
      previewBox.classList.add('invalid');
      previewText.textContent = err.message;
      if (perPcsHint) {
        perPcsHint.textContent = '';
        perPcsHint.classList.add('hidden');
      }
    }
  }

  function openEditTxnModal(txnId) {
    const txn = state.transactions.find((t) => t.id === txnId);
    if (!txn) return;
    const item = state.items.find((it) => it.id === txn.itemId);
    if (!item) {
      showToast('Is entry ka item godown mein nahi mila.', true);
      return;
    }

    $('editTxnId').value = txn.id;
    $('editTxnError').classList.add('hidden');
    const unitLbl = normalizeUnit(item.unit || txn.unit || 'Pcs');
    const bulk = isBulkUnit(unitLbl);
    const typeText =
      txn.reason === 'ADJUSTMENT'
        ? '⚙️ Manual Stock Adjustment'
        : txn.type === 'IN'
        ? '➕ Maal Aaya (Stock In)'
        : '➖ Maal Bika (Stock Out)';

    $('editTxnItemBanner').innerHTML = `
      <strong>${esc(txn.itemName)}</strong>
      <span>${esc(typeText)} · Current Stock: ${esc(formatStockDisplay(item))}</span>
    `;
    $('editTxnUnitLabel').textContent = `(${unitLbl}${bulk ? ' + Loose Pcs' : ''})`;
    $('editTxnLooseGroup').classList.toggle('hidden', !bulk);

    const pack = bulk ? Math.max(0, Number(item.piecesPerUnit || 0)) : 0;
    let initMain = txn.mainQty !== undefined ? Number(txn.mainQty) : Number(txn.qty || 0);
    let initLoose = txn.loosePcs !== undefined ? Math.round(Number(txn.loosePcs || 0)) : 0;
    if (txn.mainQty === undefined && bulk && pack >= 1) {
      const totalPcs = Math.max(0, Math.round(Number(txn.qty || 0) * pack));
      initMain = Math.floor(totalPcs / pack);
      initLoose = totalPcs % pack;
    }

    $('editTxnQty').value = initMain > 0 || initLoose === 0 ? initMain : '';
    $('editTxnLooseQty').value = initLoose > 0 ? initLoose : '';
    $('editTxnRate').value = Number(txn.rate || 0) > 0 ? Number(txn.rate) : '';
    $('editTxnDate').value = txn.date || todayStr();
    $('editTxnParty').value = txn.party || '';
    $('editTxnNote').value = txn.note || '';

    updateEditTxnPreview();
    openModal('editTxnModal');
    setTimeout(() => $('editTxnQty').focus(), 40);
  }

  function askConfirm(title, message, onOk) {
    $('confirmTitle').textContent = title;
    $('confirmMessage').textContent = message;
    confirmCallback = onOk;
    openModal('confirmModal');
  }

  async function openPhoneSyncModal() {
    closeMoreSheet();
    closeAccountSheet();
    openModal('syncModal');
    const listEl = $('lanUrlList');
    listEl.innerHTML = `
      <div class="lan-url-item">
        <code>${esc(window.location.origin)}</code>
        <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(window.location.origin)}">Copy</button>
      </div>`;
    try {
      const res = await fetch('/api/network');
      const info = await res.json();
      if (info.urls && info.urls.length) {
        listEl.innerHTML = info.urls
          .map(
            (u) => `
            <div class="lan-url-item">
              <code>${esc(u)}</code>
              <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(u)}">Copy</button>
            </div>`
          )
          .join('');
      }
    } catch {}
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(val) {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  function exportStockCsv(useReportScope = false) {
    closeMoreSheet();
    const selectedCat = useReportScope ? reportFilters.category : 'ALL';

    const items = state.items
      .filter((it) => selectedCat === 'ALL' || String(it.category || 'General') === selectedCat)
      .slice()
      .sort((a, b) => {
        const catCmp = String(a.category || 'General').localeCompare(String(b.category || 'General'));
        return catCmp !== 0 ? catCmp : a.name.localeCompare(b.name);
      });

    const header = [
      'Category',
      'Item Name',
      'SKU',
      'Godown Location',
      'Unit',
      'Total Maal Aaya',
      'Total Maal Bika',
      'Live Godown Stock',
      'Min Alert',
      'Purchase Rate',
      'Selling Rate',
      'Stock Value',
    ];

    const lines = [header.join(',')];
    let currentCat = '';
    let catTotalValue = 0;

    const pushCatSubtotal = () => {
      if (currentCat && scope === 'GROUPED' && selectedCat === 'ALL') {
        lines.push(
          [
            `${currentCat} Subtotal`,
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            Math.round(catTotalValue * 100) / 100,
          ]
            .map(csvCell)
            .join(',')
        );
      }
    };

    for (const it of items) {
      const cat = String(it.category || 'General');
      if (cat !== currentCat) {
        pushCatSubtotal();
        currentCat = cat;
        catTotalValue = 0;
        if (scope === 'GROUPED' && selectedCat === 'ALL') {
          lines.push([`--- CATEGORY: ${cat} ---`].map(csvCell).join(','));
        }
      }
      const totals = getItemTotals(it.id);
      const val = Math.round(it.stock * it.buyPrice * 100) / 100;
      catTotalValue += val;
      lines.push(
        [
          cat,
          it.name,
          it.sku,
          it.location,
          it.unit,
          totals.totalIn,
          totals.totalOut,
          it.stock,
          it.minStock,
          it.buyPrice,
          it.sellPrice,
          val,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    pushCatSubtotal();

    const suffix = selectedCat === 'ALL' ? 'grouped' : selectedCat.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadFile(`godown-stock-${suffix}-${todayStr()}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8');
    showToast('Stock sheet Excel file download ho gayi!');
  }

  function exportLedgerCsv() {
    closeMoreSheet();
    const header = [
      'Date',
      'Type',
      'Item Name',
      'Quantity',
      'Unit',
      'Rate',
      'Total Amount',
      'Before Stock',
      'After Stock',
      'Party',
      'Note',
    ];
    const rows = getFilteredLedger().map((t) =>
      [
        t.date,
        t.type === 'IN' ? 'Maal Aaya' : 'Maal Bika',
        t.itemName,
        t.qty,
        t.unit,
        t.rate,
        t.total,
        t.beforeStock,
        t.afterStock,
        t.party,
        t.note,
      ].map(csvCell)
    );
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(`godown-hisaab-${todayStr()}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    showToast('Full Hisaab Excel file download ho gayi!');
  }

  // --- Event Wiring ---

  function bindEvents() {
    $('btnGoogleLogin').addEventListener('click', () => startGoogleOAuth('select_account'));

    // Top-left Profile Avatar Drawer
    $('btnAccountProfile').addEventListener('click', openAccountSheet);
    $('btnCloseAccountSheet').addEventListener('click', closeAccountSheet);
    $('accountSheet').addEventListener('click', (e) => {
      if (e.target === $('accountSheet')) closeAccountSheet();
    });

    $('btnManualSyncNow').addEventListener('click', () => {
      if (currentSyncMode === 'offline' || !navigator.onLine) {
        showToast('⚠️ Offline — internet aate hi Google Drive par auto-sync hoga.', true);
        return;
      }
      if (currentSyncMode === 'syncing') {
        showToast('🔄 Google Drive mein sync ho raha hai...');
        return;
      }
      if (currentSyncMode === 'error' || $('btnAccountProfile').classList.contains('error')) {
        showToast('🔄 Google Drive reconnect aur sync ho raha hai...');
        ensureFreshToken()
          .then(() => initializeDriveAfterAuth(currentUser))
          .catch(() => startGoogleOAuth('', currentUser?.email || ''));
        return;
      }
      showToast('🔄 Google Drive se sync check ho raha hai...');
      if (hasPendingSync()) {
        syncQueue.enqueue(buildDriveSnapshot(state)).catch(() => {});
      } else {
        syncFromDriveIfChanged();
      }
    });

    $('btnNotificationBell').addEventListener('click', openNoticesModal);

    // Promo carousel controls (dots, swipe, dismiss)
    $('carouselDots').addEventListener('click', (e) => {
      const dot = e.target.closest('[data-slide-idx]');
      if (!dot) return;
      setCarouselSlide(Number(dot.dataset.slideIdx));
      startCarouselAutoPlay();
    });

    $('btnDismissCarousel').addEventListener('click', () => {
      try {
        sessionStorage.setItem(PROMO_DISMISSED_KEY, '1');
      } catch {}
      renderPromoCarousel();
    });

    const viewport = $('promoSlidesViewport');
    viewport.addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.changedTouches[0]?.screenX || 0;
      },
      { passive: true }
    );
    viewport.addEventListener(
      'touchend',
      (e) => {
        touchEndX = e.changedTouches[0]?.screenX || 0;
        const delta = touchEndX - touchStartX;
        if (Math.abs(delta) >= 40) {
          setCarouselSlide(delta < 0 ? carouselIndex + 1 : carouselIndex - 1);
          startCarouselAutoPlay();
        }
      },
      { passive: true }
    );

    // More drawer / bottom sheet
    $('btnMoreMenu').addEventListener('click', openMoreSheet);
    $('btnCloseMoreSheet').addEventListener('click', closeMoreSheet);
    $('moreSheet').addEventListener('click', (e) => {
      if (e.target === $('moreSheet')) closeMoreSheet();
    });

    $('btnLogout').addEventListener('click', () => {
      const tokenToRevoke = accessToken;
      const shouldLogoutServer = offlineAuthEnabled;
      clearStoredSession();
      closeAccountSheet();
      closeMoreSheet();
      showAuthGate();
      showToast('Logout ho gaya.');

      try {
        if (window.google?.accounts?.id?.disableAutoSelect) {
          window.google.accounts.id.disableAutoSelect();
        }
      } catch {}
      if (!shouldLogoutServer && tokenToRevoke && window.google?.accounts?.oauth2) {
        try {
          window.google.accounts.oauth2.revoke(tokenToRevoke, () => {});
        } catch {}
      }
      if (shouldLogoutServer) {
        fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      }
    });

    if ($('btnDisabledLogout')) {
      $('btnDisabledLogout').addEventListener('click', () => $('btnLogout').click());
    }
    if ($('btnDisabledRecheck')) {
      $('btnDisabledRecheck').addEventListener('click', async () => {
        if (!currentUser) return;
        const result = await syncCustomerToBackend(currentUser);
        if (result && result.status === 'disabled') {
          showToast('Account abhi bhi Admin dwara band hai.', true);
        } else if (result && result.status === 'active') {
          hideAccountDisabledGate();
          await completeGoogleLogin(currentUser);
          showToast('✓ Aapka account wapas chalu ho gaya hai!');
        } else {
          showToast('Status check nahi ho paya, internet check karein.', true);
        }
      });
    }

    $('btnInstallApp').addEventListener('click', triggerInstallPrompt);
    $('btnAuthInstall').addEventListener('click', triggerInstallPrompt);
    $('btnPhoneSync').addEventListener('click', openPhoneSyncModal);
    $('btnAppDemo').addEventListener('click', () => openDemoWalkthrough(0));
    $('btnBusinessProfile').addEventListener('click', () => openBusinessProfileModal(false));
    $('btnAdminCustomers').addEventListener('click', openAdminModal);
    $('btnCustomerSupport').addEventListener('click', openSupportModal);
    $('btnAuthSupport').addEventListener('click', openSupportModal);

    // Business Profile form submit
    $('businessProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const savedAt = new Date().toISOString();
      const ownerName = $('bpOwnerName').value.trim();
      const shopName = $('bpShopName').value.trim();
      const phone = $('bpPhone').value.trim();
      const address = $('bpAddress') ? $('bpAddress').value.trim() : '';
      const city = $('bpCity').value.trim();
      const businessType = $('bpBusinessType').value || 'Wholesaler';
      const email = currentUser?.email || $('bpEmail').value.trim();

      const bpRecord = {
        ownerName: ownerName || currentUser?.name || 'User',
        email,
        shopName,
        phone,
        address,
        city,
        businessType,
        updatedAt: savedAt,
      };

      currentUser = {
        ...(currentUser || {}),
        name: bpRecord.ownerName,
        email,
        shopName,
        phone,
        address,
        city,
        businessType,
        profileUpdatedAt: savedAt,
      };

      saveStoredBusinessProfile(bpRecord);
      state = { ...normalizeState(state), businessProfile: bpRecord };
      saveSession();
      saveLocalCache(currentUser, state);
      markPendingSync(true);
      renderUserProfile(currentUser);
      closeModal('businessProfileModal');
      showToast('✓ Business profile save ho gayi aur Google Drive par sync ho rahi hai!');

      syncCustomerToBackend(currentUser);

      if (navigator.onLine) {
        debouncedAutoSync.cancel();
        updateDriveStatus('syncing');
        if (driveFileId) {
          syncQueue.enqueue(buildDriveSnapshot(state)).catch(() => {});
        } else {
          ensureFreshToken()
            .then(() => initializeDriveAfterAuth(currentUser))
            .catch(() => {});
        }
      } else {
        updateDriveStatus('offline');
      }
    });

    // Customer Support ticket submit
    $('supportTicketForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('btnSendSupportTicket');
      btn.disabled = true;
      const contactVal = $('supportContact').value.trim();
      const isEmail = contactVal.includes('@');
      try {
        const res = await fetch('/api/support-ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: $('supportName').value.trim(),
            email: isEmail ? contactVal : currentUser?.email || '',
            phone: !isEmail ? contactVal : currentUser?.phone || '',
            shopName: currentUser?.shopName || '',
            message: $('supportMessage').value.trim(),
            device: detectDeviceType(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Message bhejne mein error aaya.');
        $('supportMessage').value = '';
        closeModal('supportModal');
        showToast('✓ Aapka message JPS Studio team ko bhej diya gaya hai!');
      } catch (err) {
        showToast(err.message, true);
      } finally {
        btn.disabled = false;
      }
    });

    // Admin modal controls
    $('tabAdminCustomers').addEventListener('click', () => {
      $('tabAdminCustomers').classList.add('active');
      $('tabAdminSupport').classList.remove('active');
      $('adminCustomersPane').classList.remove('hidden');
      $('adminSupportPane').classList.add('hidden');
    });
    $('tabAdminSupport').addEventListener('click', () => {
      $('tabAdminSupport').classList.add('active');
      $('tabAdminCustomers').classList.remove('active');
      $('adminSupportPane').classList.remove('hidden');
      $('adminCustomersPane').classList.add('hidden');
    });
    $('adminCustomerSearch').addEventListener('input', renderAdminCustomersList);
    $('btnExportCustomersExcel').addEventListener('click', exportCustomersExcel);
    $('adminCustomersList').addEventListener('change', async (e) => {
      const toggle = e.target.closest('[data-toggle-customer-status]');
      if (!toggle) return;
      const email = toggle.dataset.toggleCustomerStatus;
      const nextStatus = toggle.checked ? 'active' : 'disabled';
      toggle.disabled = true;
      try {
        const headers = {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        };
        const res = await fetch(`/api/admin/customers/${encodeURIComponent(email)}/status`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ status: nextStatus }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toggle.checked = !toggle.checked;
          showToast(data.error || 'Status update fail hua.', true);
          return;
        }
        const localCust = adminCustomersData.find((c) => c.email === email);
        if (localCust) localCust.status = data.customer?.status || nextStatus;
        renderAdminCustomersList();
        showToast(
          nextStatus === 'disabled'
            ? `🚫 ${email} ka account band (Disabled) kar diya gaya.`
            : `✓ ${email} ka account wapas chalu (Active) kar diya gaya.`
        );
      } catch {
        toggle.checked = !toggle.checked;
        showToast('Network error: status update nahi ho paya.', true);
      } finally {
        toggle.disabled = false;
      }
    });
    $('adminTicketsList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-toggle-ticket]');
      if (!btn) return;
      const id = btn.dataset.toggleTicket;
      const status = btn.dataset.nextStatus;
      const headers = {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      };
      const res = await fetch(`/api/admin/support-tickets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const t = adminTicketsData.find((x) => x.id === id);
        if (t) t.status = status;
        renderAdminTicketsList();
      }
    });

    // Welcome & Demo Walkthrough modals
    $('btnStartWelcomeDemo').addEventListener('click', () => openDemoWalkthrough(0));
    $('btnSkipWelcomeDemo').addEventListener('click', () => closeModal('welcomeDemoModal'));
    $('btnSkipWelcomeX').addEventListener('click', () => closeModal('welcomeDemoModal'));
    $('btnCloseDemoGuide').addEventListener('click', () => closeModal('demoGuideModal'));
    $('btnDemoSkip').addEventListener('click', () => closeModal('demoGuideModal'));
    $('btnDemoBack').addEventListener('click', () => {
      if (demoStepIdx > 0) {
        demoStepIdx -= 1;
        renderDemoStep();
      }
    });
    $('btnDemoNext').addEventListener('click', () => {
      if (demoStepIdx < DEMO_STEPS.length - 1) {
        demoStepIdx += 1;
        renderDemoStep();
      } else {
        closeModal('demoGuideModal');
      }
    });

    // Navigation (Sidebar + Bottom Nav)
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });
    $('btnViewAllLedger').addEventListener('click', () => navigateTo('ledger'));

    // Quick Actions & AI Bill Scan triggers
    $('btnQuickIn').addEventListener('click', () => openTxnPage('IN'));
    $('btnQuickOut').addEventListener('click', () => openTxnPage('OUT'));
    $('btnAddItem').addEventListener('click', () => openItemPage());
    $('btnQuickScanBill').addEventListener('click', openScanBillPage);
    $('btnSidebarIn').addEventListener('click', () => openTxnPage('IN'));
    $('btnSidebarOut').addEventListener('click', () => openTxnPage('OUT'));
    $('btnSidebarScanBill').addEventListener('click', openScanBillPage);
    $('btnSidebarItem').addEventListener('click', () => openItemPage());
    $('btnTxnScanBill').addEventListener('click', openScanBillPage);
    $('btnStockAddItem').addEventListener('click', () => openItemPage());
    $('btnEmptyAddItem').addEventListener('click', () => openItemPage());
    $('btnHomeEmptyAdd').addEventListener('click', () => openItemPage());

    // Dedicated full-screen page back buttons
    $('btnCloseTxnPage').addEventListener('click', () => closeFullPage('txnPage'));
    $('btnCloseItemPage').addEventListener('click', () => closeFullPage('itemPage'));
    $('btnCloseScanPage').addEventListener('click', () => closeFullPage('scanBillPage'));
    document.querySelectorAll('[data-close-page]').forEach((btn) => {
      btn.addEventListener('click', () => closeFullPage(btn.dataset.closePage));
    });

    // AI Bill Scan controls
    $('btnScanCamera').addEventListener('click', () => $('scanCameraInput').click());
    $('btnScanGallery').addEventListener('click', () => $('scanGalleryInput').click());
    $('scanCameraInput').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      handleBillImageUpload(f);
    });
    $('scanGalleryInput').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      handleBillImageUpload(f);
    });
    $('btnAddScanRow').addEventListener('click', () => {
      scanDraftRows.push({
        selected: true,
        itemName: '',
        category: 'General',
        customCategory: '',
        quantity: 1,
        loosePcs: 0,
        unit: 'Case',
        purchaseRate: 0,
      });
      $('scanResultsSection').classList.remove('hidden');
      renderScanRows();
    });
    $('scanItemsList').addEventListener('input', (e) => {
      const card = e.target.closest('[data-scan-idx]');
      if (!card) return;
      const idx = Number(card.dataset.scanIdx);
      const field = e.target.dataset.scanField;
      if (!field || !scanDraftRows[idx]) return;
      if (field === 'selected') scanDraftRows[idx].selected = e.target.checked;
      else if (field === 'quantity' || field === 'purchaseRate' || field === 'loosePcs' || field === 'piecesPerUnit') {
        scanDraftRows[idx][field] = e.target.value;
        if (field !== 'loosePcs' && field !== 'piecesPerUnit') scanDraftRows[idx].manualEdited = true;
      } else {
        scanDraftRows[idx][field] = e.target.value;
      }
      const pillEl = card.querySelector(`[data-scan-pill="${idx}"]`);
      if (pillEl) {
        const pill = buildScanCalcPillInfo(scanDraftRows[idx]);
        pillEl.className = pill.cls;
        pillEl.textContent = pill.text;
      }
      renderScanInvoiceMatchCard();
    });
    $('scanItemsList').addEventListener('change', (e) => {
      const card = e.target.closest('[data-scan-idx]');
      if (!card) return;
      const idx = Number(card.dataset.scanIdx);
      const field = e.target.dataset.scanField;
      if (!field || !scanDraftRows[idx]) return;
      if (field === 'selected') {
        scanDraftRows[idx].selected = e.target.checked;
        renderScanInvoiceMatchCard();
      } else {
        scanDraftRows[idx][field] = e.target.value;
      }
      if (field === 'customCategory') {
        const cleanCat = String(e.target.value || '').trim();
        if (cleanCat) {
          saveCustomCategory(cleanCat);
          scanDraftRows[idx].category = cleanCat;
          scanDraftRows[idx].customCategory = '';
          renderScanRows();
        }
      }
      if (field === 'itemName' || field === 'unit' || field === 'category') renderScanRows();
    });
    $('scanItemsList').addEventListener('click', (e) => {
      const remBtn = e.target.closest('[data-remove-scan]');
      if (!remBtn) return;
      const idx = Number(remBtn.dataset.removeScan);
      scanDraftRows.splice(idx, 1);
      renderScanRows();
    });
    $('btnConfirmScanItems').addEventListener('click', confirmScanItemsToStock);

    // Item Category select + custom field toggle
    $('itemCategorySelect').addEventListener('change', () => {
      const isCustom = $('itemCategorySelect').value === '__custom__';
      $('itemCategoryCustom').classList.toggle('hidden', !isCustom);
      if (isCustom) $('itemCategoryCustom').focus();
    });

    // Demo Data
    const seedHandler = () => {
      closeMoreSheet();
      commitStateMutation(createDemoData());
      showToast('Sample godown data load ho gaya!');
    };
    $('btnEmptyLoadDemo').addEventListener('click', seedHandler);
    $('btnHomeEmptyDemo').addEventListener('click', seedHandler);
    $('btnLoadDemo').addEventListener('click', () => {
      closeMoreSheet();
      if (state.items.length > 0) {
        askConfirm(
          'Load Sample Data?',
          'Isse abhi ka data replace hokar demo godown data aa jayega. Continue karein?',
          seedHandler
        );
      } else {
        seedHandler();
      }
    });

    $('btnLangToggle').addEventListener('click', () => {
      const acc = $('langAccordion');
      const isOpen = acc.classList.toggle('open');
      $('btnLangToggle').setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      acc.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    });

    $('langAccordion').addEventListener('click', (e) => {
      const opt = e.target.closest('[data-lang-pick]');
      if (!opt) return;
      setLanguage(opt.dataset.langPick);
    });

    $('btnExportStockCsv').addEventListener('click', () => exportStockCsv(false));
    $('btnExportLedgerCsv').addEventListener('click', exportLedgerCsv);
    $('btnReportCsv').addEventListener('click', () => exportStockCsv(true));
    $('btnPrintStock').addEventListener('click', () => {
      closeMoreSheet();
      window.print();
    });
    $('btnReportPrint').addEventListener('click', () => window.print());

    $('btnBackupJson').addEventListener('click', () => {
      closeMoreSheet();
      downloadFile(
        `godown-backup-${todayStr()}.json`,
        JSON.stringify(buildDriveSnapshot(state), null, 2),
        'application/json'
      );
      showToast('Backup file phone mein save ho gayi!');
    });

    $('btnRestoreJson').addEventListener('click', () => {
      closeMoreSheet();
      $('restoreFileInput').click();
    });
    $('restoreFileInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const nextState = sanitizeImportPayload(parsed);
        if (parsed?.businessProfile) {
          applyMergedBusinessProfile(parsed.businessProfile, currentUser);
        }
        commitStateMutation(nextState);
        showToast('Backup restore ho gaya aur Google Drive mein sync ho raha hai!');
      } catch (err) {
        showToast('Backup restore fail: ' + err.message, true);
      } finally {
        e.target.value = '';
      }
    });

    $('btnResetAll').addEventListener('click', () => {
      closeMoreSheet();
      askConfirm(
        'Sabhi Data Clear Karein?',
        'Saare items aur hisaab delete ho jayenge. Pehle backup file save karna achha rahega!',
        () => {
          commitStateMutation({ items: [], transactions: [], updatedAt: new Date().toISOString() });
          showToast('Saara data clear ho gaya.');
        }
      );
    });

    // Low stock shortcuts (whole compact bar + View Stock link + Low KPI card)
    const showLowOnly = () => {
      navigateTo('stock');
      stockFilters.status = 'LOW';
      renderStockPage();
    };
    $('btnKpiLowStock').addEventListener('click', showLowOnly);
    $('btnShowOnlyLow').addEventListener('click', (e) => {
      e.stopPropagation();
      showLowOnly();
    });
    $('lowStockBanner').addEventListener('click', showLowOnly);
    $('lowStockBanner').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showLowOnly();
      }
    });

    // Home dashboard quick A-Z search
    if ($('homeQuickSearch')) {
      $('homeQuickSearch').addEventListener('input', renderHomeSearchResults);
    }
    if ($('btnClearHomeSearch')) {
      $('btnClearHomeSearch').addEventListener('click', () => {
        $('homeQuickSearch').value = '';
        renderHomeSearchResults();
      });
    }

    // Stock search & filter pill trigger
    $('stockSearch').addEventListener('input', renderStockPage);
    if ($('btnClearStockSearch')) {
      $('btnClearStockSearch').addEventListener('click', () => {
        $('stockSearch').value = '';
        renderStockPage();
      });
    }
    $('btnStockFilterOpen').addEventListener('click', () => openUnifiedFilterSheet('stock'));

    // Ledger search & filter pill trigger
    $('ledgerSearch').addEventListener('input', renderLedgerPage);
    if ($('btnClearLedgerSearch')) {
      $('btnClearLedgerSearch').addEventListener('click', () => {
        $('ledgerSearch').value = '';
        renderLedgerPage();
      });
    }
    $('btnLedgerFilterOpen').addEventListener('click', () => openUnifiedFilterSheet('ledger'));

    // Report search & filter pill trigger
    if ($('reportSearch')) {
      $('reportSearch').addEventListener('input', renderReportPage);
    }
    if ($('btnClearReportSearch')) {
      $('btnClearReportSearch').addEventListener('click', () => {
        $('reportSearch').value = '';
        renderReportPage();
      });
    }
    $('btnReportFilterOpen').addEventListener('click', () => openUnifiedFilterSheet('report'));
    if ($('reportQuickDates')) {
      $('reportQuickDates').addEventListener('click', (e) => {
        const pill = e.target.closest('[data-report-date]');
        if (!pill) return;
        reportFilters.datePreset = pill.dataset.reportDate || 'today';
        reportFilters.fromDate = '';
        reportFilters.toDate = '';
        renderReportPage();
      });
    }

    // Unified Filter Bottom Sheet controls
    $('btnCloseUnifiedFilter').addEventListener('click', closeUnifiedFilterSheet);
    $('unifiedFilterSheet').addEventListener('click', (e) => {
      if (e.target === $('unifiedFilterSheet')) closeUnifiedFilterSheet();
    });
    $('unifiedFilterBody').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-uf-field]');
      if (!chip) return;
      const field = chip.dataset.ufField;
      const val = chip.dataset.ufVal;
      draftFilters[field] = val;
      renderUnifiedFilterBody();
    });
    $('unifiedFilterBody').addEventListener('change', (e) => {
      const sel = e.target.closest('[data-uf-select]');
      if (sel) {
        draftFilters[sel.dataset.ufSelect] = sel.value;
      }
      if (e.target.id === 'ufFromDate') draftFilters.fromDate = e.target.value;
      if (e.target.id === 'ufToDate') draftFilters.toDate = e.target.value;
    });
    $('btnUnifiedClearAll').addEventListener('click', () => {
      resetTargetFilters(activeFilterTarget, true);
      closeUnifiedFilterSheet();
    });
    $('btnUnifiedApply').addEventListener('click', applyUnifiedFilters);

    // Admin search clear
    if ($('btnClearAdminSearch')) {
      $('btnClearAdminSearch').addEventListener('click', () => {
        $('adminCustomerSearch').value = '';
        renderAdminCustomersList();
      });
    }

    // Delegated clicks
    document.body.addEventListener('click', (e) => {
      const resetFiltersBtn = e.target.closest('[data-reset-filters]');
      if (resetFiltersBtn) {
        resetTargetFilters(resetFiltersBtn.dataset.resetFilters, true);
        return;
      }

      const copyBtn = e.target.closest('[data-copy-url]');
      if (copyBtn) {
        const url = copyBtn.dataset.copyUrl;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(
            () => showToast(`Copied: ${url}`),
            () => showToast(url)
          );
        } else {
          showToast(url);
        }
        return;
      }

      const closeTarget = e.target.closest('[data-close]');
      if (closeTarget) {
        closeModal(closeTarget.dataset.close);
        return;
      }

      const inBtn = e.target.closest('[data-quick-in]');
      if (inBtn) {
        openTxnPage('IN', inBtn.dataset.quickIn);
        return;
      }

      const outBtn = e.target.closest('[data-quick-out]');
      if (outBtn) {
        openTxnPage('OUT', outBtn.dataset.quickOut);
        return;
      }

      const ledgerBtn = e.target.closest('[data-view-ledger]');
      if (ledgerBtn) {
        ledgerFilters.itemId = ledgerBtn.dataset.viewLedger;
        navigateTo('ledger');
        renderLedgerPage();
        return;
      }

      const editBtn = e.target.closest('[data-edit-item]');
      if (editBtn) {
        const item = state.items.find((i) => i.id === editBtn.dataset.editItem);
        if (item) openItemPage(item);
        return;
      }

      const delItemBtn = e.target.closest('[data-delete-item]');
      if (delItemBtn) {
        const item = state.items.find((i) => i.id === delItemBtn.dataset.deleteItem);
        if (!item) return;
        askConfirm(
          'Item Delete Karein?',
          `"${item.name}" aur iski saari entries delete ho jayengi. Kya aap pakka delete karna chahte hain?`,
          () => {
            const res = deleteItemFromState(state, item.id);
            commitStateMutation(res.state);
            showToast(`"${item.name}" delete ho gaya.`);
          }
        );
        return;
      }

      const editTxnBtn = e.target.closest('[data-edit-txn]');
      if (editTxnBtn) {
        openEditTxnModal(editTxnBtn.dataset.editTxn);
        return;
      }

      const delTxnBtn = e.target.closest('[data-delete-txn]');
      if (delTxnBtn) {
        const txn = state.transactions.find((t) => t.id === delTxnBtn.dataset.deleteTxn);
        if (!txn) return;
        askConfirm(
          'Entry Undo / Delete Karein?',
          `"${txn.itemName}" ki ${txn.type === 'IN' ? '+' : '−'}${fmtNum(txn.qty)} ${
            txn.unit
          } entry hatakar stock wapas adjust ho jayega.`,
          () => {
            try {
              const res = deleteTransactionFromState(state, txn.id);
              commitStateMutation(res.state);
              showToast('Entry undo ho gayi aur stock update ho gaya!');
            } catch (err) {
              showToast(err.message, true);
            }
          }
        );
      }
    });

    // Modal backdrop & Escape
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((b) => b.classList.add('hidden'));
        closeMoreSheet();
        closeAccountSheet();
        closeUnifiedFilterSheet();
        closeFullPage('txnPage');
        closeFullPage('itemPage');
        closeFullPage('scanBillPage');
      }
    });

    $('confirmOkBtn').addEventListener('click', async () => {
      closeModal('confirmModal');
      if (typeof confirmCallback === 'function') {
        const fn = confirmCallback;
        confirmCallback = null;
        await fn();
      }
    });

    // Txn page controls
    $('switchIn').addEventListener('click', () => setTxnType('IN'));
    $('switchOut').addEventListener('click', () => setTxnType('OUT'));
    if ($('txnItemSearch')) {
      $('txnItemSearch').addEventListener('input', () => renderTxnItemOptions());
    }
    if ($('btnClearTxnItemSearch')) {
      $('btnClearTxnItemSearch').addEventListener('click', () => {
        $('txnItemSearch').value = '';
        renderTxnItemOptions();
      });
    }
    $('txnItem').addEventListener('change', () => {
      $('txnRate').dataset.autoSet = 'auto';
      updateTxnItemDetails();
    });
    $('txnQty').addEventListener('input', updateTxnPreview);
    if ($('txnLooseQty')) $('txnLooseQty').addEventListener('input', updateTxnPreview);
    $('txnRate').addEventListener('input', () => {
      $('txnRate').dataset.autoSet = 'manual';
      updateTxnPreview();
    });

    $('txnForm').addEventListener('submit', (e) => {
      e.preventDefault();
      $('txnError').classList.add('hidden');
      try {
        const item = state.items.find((i) => i.id === $('txnItem').value);
        const loosePcs =
          item && isBulkUnit(item.unit) && $('txnLooseQty')
            ? Math.max(0, Math.round(Number($('txnLooseQty').value || 0)))
            : 0;
        const payload = {
          itemId: $('txnItem').value,
          type: txnModalType,
          qty: Number($('txnQty').value || 0),
          loosePcs,
          rate: $('txnRate').value === '' ? undefined : Number($('txnRate').value),
          date: $('txnDate').value,
          party: $('txnParty').value.trim(),
          note: $('txnNote').value.trim(),
        };
        const res = recordTransactionInState(state, payload);
        closeFullPage('txnPage');
        commitStateMutation(res.state);
        const verb = txnModalType === 'IN' ? 'godown mein add hua' : 'bik gaya';
        showToast(
          `✓ ${fmtTxnQtyDisplay(res.transaction)} ${res.transaction.itemName} ${verb}!`
        );
      } catch (err) {
        $('txnError').textContent = err.message;
        $('txnError').classList.remove('hidden');
      }
    });

    if ($('editTxnQty')) $('editTxnQty').addEventListener('input', updateEditTxnPreview);
    if ($('editTxnLooseQty')) $('editTxnLooseQty').addEventListener('input', updateEditTxnPreview);
    if ($('editTxnRate')) $('editTxnRate').addEventListener('input', updateEditTxnPreview);
    if ($('editTxnForm')) {
      $('editTxnForm').addEventListener('submit', (e) => {
        e.preventDefault();
        $('editTxnError').classList.add('hidden');
        try {
          const txnId = $('editTxnId').value;
          const existing = state.transactions.find((t) => t.id === txnId);
          const item = existing ? state.items.find((it) => it.id === existing.itemId) : null;
          const loosePcs =
            item && isBulkUnit(item.unit) && $('editTxnLooseQty')
              ? Math.max(0, Math.round(Number($('editTxnLooseQty').value || 0)))
              : 0;
          const res = editTransactionInState(state, txnId, {
            qty: Number($('editTxnQty').value || 0),
            loosePcs,
            rate: $('editTxnRate').value === '' ? 0 : Number($('editTxnRate').value),
            date: $('editTxnDate').value,
            party: $('editTxnParty').value.trim(),
            note: $('editTxnNote').value.trim(),
          });
          closeModal('editTxnModal');
          commitStateMutation(res.state);
          showToast('✓ Ledger entry update ho gayi aur current stock recalculate ho gaya!');
        } catch (err) {
          $('editTxnError').textContent = err.message;
          $('editTxnError').classList.remove('hidden');
        }
      });
    }

    $('itemUnit').addEventListener('change', updateItemPackFieldsVisibility);
    if ($('itemPackSize')) $('itemPackSize').addEventListener('input', updateItemPerPcsRatesHint);
    $('itemBuyPrice').addEventListener('input', updateItemPerPcsRatesHint);
    $('itemSellPrice').addEventListener('input', updateItemPerPcsRatesHint);

    // Item page submit
    $('itemForm').addEventListener('submit', (e) => {
      e.preventDefault();
      $('itemError').classList.add('hidden');
      const editId = $('editItemId').value;
      const minRaw = $('itemMinStock').value.trim();
      const buyRaw = $('itemBuyPrice').value.trim();
      const sellRaw = $('itemSellPrice').value.trim();
      const openRaw = $('itemOpeningStock').value.trim();
      const packRaw = $('itemPackSize') ? $('itemPackSize').value.trim() : '';
      const openLooseRaw = $('itemOpeningLoosePcs') ? $('itemOpeningLoosePcs').value.trim() : '';

      const selCat = $('itemCategorySelect').value;
      const category =
        selCat === '__custom__'
          ? $('itemCategoryCustom').value.trim() || 'General'
          : selCat;
      saveCustomCategory(category);

      const unit = $('itemUnit').value;
      const payload = {
        name: $('itemName').value.trim(),
        unit,
        piecesPerUnit: isBulkUnit(unit) && packRaw !== '' ? Number(packRaw) : 0,
        category,
        minStock: minRaw === '' ? (editId ? 0 : 5) : Number(minRaw),
        buyPrice: buyRaw === '' ? 0 : Number(buyRaw),
        sellPrice: sellRaw === '' ? 0 : Number(sellRaw),
        location: $('itemLocation').value.trim() || 'Main Godown',
        sku: $('itemSku').value.trim(),
      };
      if (editId) {
        if (openRaw !== '') {
          payload.currentStock = Number(openRaw);
        }
        if (isBulkUnit(unit)) {
          payload.currentLoosePcs = openLooseRaw === '' ? 0 : Number(openLooseRaw);
        }
      } else {
        payload.openingStock = openRaw === '' ? 0 : Number(openRaw);
        payload.openingLoosePcs = isBulkUnit(unit) && openLooseRaw !== '' ? Number(openLooseRaw) : 0;
      }

      try {
        if (editId) {
          const res = updateItemInState(state, editId, payload);
          commitStateMutation(res.state);
          showToast(
            res.adjustmentTransaction
              ? `✓ "${payload.name}" update hua aur Stock Adjustment ledger mein save hua!`
              : `✓ "${payload.name}" update ho gaya!`
          );
        } else {
          const res = addItemToState(state, payload);
          commitStateMutation(res.state);
          showToast(`✓ "${payload.name}" add ho gaya!`);
        }
        closeFullPage('itemPage');
      } catch (err) {
        $('itemError').textContent = err.message;
        $('itemError').classList.remove('hidden');
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtons();
    showToast('✓ Godown Hisaab app install ho gaya!');
  });

  window.addEventListener('online', () => {
    if (!currentUser) return;
    if (hasPendingSync()) {
      updateDriveStatus('syncing');
      debouncedAutoSync.flushNow();
      syncQueue.enqueue(buildDriveSnapshot(state)).catch(() => {});
    } else {
      syncFromDriveIfChanged();
    }
  });

  window.addEventListener('offline', () => {
    if (currentUser) updateDriveStatus('offline');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncFromDriveIfChanged();
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  bindEvents();
  updateInstallButtons();
  loadRemoteNoticesAndAds();
  restoreSessionOnBoot();
  if (new URLSearchParams(window.location.search).get('support') === '1') {
    setTimeout(openSupportModal, 300);
  }
})();
