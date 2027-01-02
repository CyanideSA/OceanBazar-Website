import { prisma } from '../lib/prisma';
import { getRedisClient } from '../cache/redisClient';

const SYNONYM_CACHE_KEY = 'search:synonyms:map:v1';
const SYNONYM_CACHE_TTL = 300;

/**
 * 215+ curated Bangladesh Banglish / English / Bangla e-commerce search synonyms.
 * Seeded idempotently (ON CONFLICT DO NOTHING) and editable from Admin CRM.
 */
export const DEFAULT_BANGLISH_SYNONYMS: Array<{ term: string; synonyms: string[]; locale?: string }> = [
  // Beauty, Skincare & Korean Beauty
  { term: 'nokh', synonyms: ['nail', 'nails', 'press-on nails', 'false nails', 'nail art', 'নখ'] },
  { term: 'nak', synonyms: ['nose', 'nose strip', 'blackhead', 'নাক'] },
  { term: 'nail', synonyms: ['nokh', 'press-on', 'manicure', 'nail polish', 'নখ'] },
  { term: 'nelpolish', synonyms: ['nail polish', 'nail paint', 'nail', 'নেইল পলিশ'] },
  { term: 'nailpolish', synonyms: ['nail polish', 'nail paint', 'nail', 'নেইল পলিশ'] },
  { term: 'mukher', synonyms: ['face', 'facial', 'skincare', 'skin', 'মুখ'] },
  { term: 'mukh', synonyms: ['face', 'facial', 'skincare', 'facewash', 'মুখ'] },
  { term: 'twok', synonyms: ['skin', 'skincare', 'lotion', 'cream', 'ত্বক'] },
  { term: 'tok', synonyms: ['skin', 'skincare', 'cream', 'serum', 'ত্বক'] },
  { term: 'krim', synonyms: ['cream', 'moisturizer', 'day cream', 'night cream', 'ক্রিম'] },
  { term: 'crem', synonyms: ['cream', 'moisturizer', 'ক্রিম'] },
  { term: 'loshon', synonyms: ['lotion', 'body lotion', 'moisturizer', 'লোশন'] },
  { term: 'loson', synonyms: ['lotion', 'body lotion', 'লোশন'] },
  { term: 'seram', synonyms: ['serum', 'face serum', 'vitamin c', 'niacinamide', 'সিরাম'] },
  { term: 'siram', synonyms: ['serum', 'face serum', 'সিরাম'] },
  { term: 'feswash', synonyms: ['facewash', 'face wash', 'cleanser', 'foam cleanser', 'ফেসওয়াশ'] },
  { term: 'facewas', synonyms: ['facewash', 'face wash', 'cleanser', 'ফেসওয়াশ'] },
  { term: 'saban', synonyms: ['soap', 'bath soap', 'body wash', 'cleanser', 'সাবান'] },
  { term: 'shaban', synonyms: ['soap', 'body wash', 'সাবান'] },
  { term: 'mask', synonyms: ['sheet mask', 'face mask', 'clay mask', 'korean mask', 'মাস্ক'] },
  { term: 'masque', synonyms: ['sheet mask', 'face mask', 'মাস্ক'] },
  { term: 'sheetmask', synonyms: ['sheet mask', 'face mask', 'korean skincare', 'শিট মাস্ক'] },
  { term: 'sunskrin', synonyms: ['sunscreen', 'sunblock', 'spf', 'uv protection', 'সানস্ক্রিন'] },
  { term: 'sunblok', synonyms: ['sunscreen', 'sunblock', 'spf', 'সানস্ক্রিন'] },
  { term: 'sanskrin', synonyms: ['sunscreen', 'sunblock', 'spf', 'সানস্ক্রিন'] },
  { term: 'tonar', synonyms: ['toner', 'face toner', 'mist', 'টোনার'] },
  { term: 'skrab', synonyms: ['scrub', 'exfoliator', 'face scrub', 'body scrub', 'স্ক্রাব'] },
  { term: 'forsa', synonyms: ['brightening', 'whitening', 'glow', 'vitamin c', 'niacinamide'] },
  { term: 'brono', synonyms: ['acne', 'pimple', 'salicylic', 'tea tree', 'spot', 'ব্রণ'] },
  { term: 'bron', synonyms: ['acne', 'pimple', 'salicylic', 'anti acne', 'ব্রণ'] },
  { term: 'pimpel', synonyms: ['pimple', 'acne', 'pimple patch', 'ব্রণ'] },
  { term: 'dag', synonyms: ['dark spot', 'hyperpigmentation', 'blemish', 'niacinamide', 'দাগ'] },
  { term: 'chokh', synonyms: ['eye', 'eye cream', 'eyeliner', 'mascara', 'kajal', 'চোখ'] },
  { term: 'kajol', synonyms: ['kajal', 'eyeliner', 'kohl', 'eye', 'কাজল'] },
  { term: 'lipstik', synonyms: ['lipstick', 'lip tint', 'lip gloss', 'lip balm', 'লিপস্টিক'] },
  { term: 'lipstyk', synonyms: ['lipstick', 'lip tint', 'lip gloss', 'লিপস্টিক'] },
  { term: 'thot', synonyms: ['lip', 'lipstick', 'lip balm', 'lip tint', 'lip mask', 'ঠোঁট'] },
  { term: 'blash', synonyms: ['blush', 'cheek tint', 'blusher', 'ব্লাশ'] },
  { term: 'faundeshon', synonyms: ['foundation', 'bb cream', 'cc cream', 'concealer', 'ফাউন্ডেশন'] },
  { term: 'paudar', synonyms: ['powder', 'compact powder', 'face powder', 'loose powder', 'পাউডার'] },
  { term: 'mekap', synonyms: ['makeup', 'cosmetics', 'lipstick', 'foundation', 'মেকআপ'] },
  { term: 'mekup', synonyms: ['makeup', 'cosmetics', 'মেকআপ'] },
  { term: 'korean', synonyms: ['k-beauty', 'korean beauty', 'sheet mask', 'cosrx', 'snail mucin', 'কোরিয়ান'] },
  // Hair Care
  { term: 'chul', synonyms: ['hair', 'shampoo', 'hair oil', 'conditioner', 'hair mask', 'চুল'] },
  { term: 'cul', synonyms: ['hair', 'shampoo', 'hair oil', 'চুল'] },
  { term: 'shempu', synonyms: ['shampoo', 'hair wash', 'anti dandruff', 'শ্যাম্পু'] },
  { term: 'shampu', synonyms: ['shampoo', 'hair wash', 'শ্যাম্পু'] },
  { term: 'tel', synonyms: ['oil', 'hair oil', 'argan oil', 'essential oil', 'তেল'] },
  { term: 'khushki', synonyms: ['dandruff', 'anti dandruff', 'scalp', 'shampoo', 'খুশকি'] },
  { term: 'chiruni', synonyms: ['comb', 'hair brush', 'detangler', 'চিরুনি'] },
  { term: 'klip', synonyms: ['hair clip', 'claw clip', 'hairpin', 'accessories', 'ক্লিপ'] },
  { term: 'band', synonyms: ['hair band', 'headband', 'scrunchie', 'rubber band', 'ব্যান্ড'] },
  // Fragrance & Perfumes
  { term: 'ator', synonyms: ['attar', 'perfume', 'fragrance', 'oud', 'body mist', 'আতর'] },
  { term: 'atar', synonyms: ['attar', 'perfume', 'fragrance', 'আতর'] },
  { term: 'parfium', synonyms: ['perfume', 'fragrance', 'body mist', 'cologne', 'পারফিউম'] },
  { term: 'parfum', synonyms: ['perfume', 'fragrance', 'body spray', 'পারফিউম'] },
  { term: 'bodi spray', synonyms: ['body spray', 'deodorant', 'body mist', 'perfume', 'বডি স্প্রে'] },
  { term: 'sent', synonyms: ['scent', 'perfume', 'fragrance', 'body mist', 'সেন্ট'] },
  // Fashion, Apparel & Clothing
  { term: 'jama', synonyms: ['dress', 'kurti', 'tops', 'shirt', 'clothing', 'জামা'] },
  { term: 'kapor', synonyms: ['clothes', 'apparel', 'fabric', 'dress', 'tops', 'কাপড়'] },
  { term: 'top', synonyms: ['tops', 'blouse', 'tunic', 'shirt', 'টপস'] },
  { term: 'tshirt', synonyms: ['t-shirt', 'tee', 'polo', 'tops', 'টি-শার্ট'] },
  { term: 'shart', synonyms: ['shirt', 't-shirt', 'tops', 'শার্ট'] },
  { term: 'pent', synonyms: ['pant', 'pants', 'jeans', 'trouser', 'palazzo', 'প্যান্ট'] },
  { term: 'jins', synonyms: ['jeans', 'denim', 'pant', 'জিন্স'] },
  { term: 'shari', synonyms: ['saree', 'sari', 'jamdani', 'silk', 'শাড়ি'] },
  { term: 'sari', synonyms: ['saree', 'shari', 'শাড়ি'] },
  { term: 'kamij', synonyms: ['kameez', 'salwar kameez', 'three piece', 'kurti', 'কামিজ'] },
  { term: 'kamiz', synonyms: ['kameez', 'salwar kameez', 'three piece', 'kurti', 'কামিজ'] },
  { term: 'urna', synonyms: ['orna', 'dupatta', 'scarf', 'shawl', 'ওড়না'] },
  { term: 'orna', synonyms: ['dupatta', 'scarf', 'hijab', 'ওড়না'] },
  { term: 'hijab', synonyms: ['scarf', 'khimar', 'abaya', 'borka', 'হিজাব'] },
  { term: 'borka', synonyms: ['burqa', 'abaya', 'hijab', 'modest wear', 'বোরকা'] },
  { term: 'panjabi', synonyms: ['punjabi', 'kurta', 'men wear', 'পাঞ্জাবি'] },
  { term: 'hudi', synonyms: ['hoodie', 'sweatshirt', 'jacket', 'winter', 'হুডি'] },
  { term: 'jeket', synonyms: ['jacket', 'coat', 'blazer', 'winter', 'জ্যাকেট'] },
  { term: 'soyetar', synonyms: ['sweater', 'cardigan', 'knitwear', 'winter', 'সোয়েটার'] },
  { term: 'moja', synonyms: ['socks', 'stockings', 'ankle socks', 'মোজা'] },
  { term: 'tupi', synonyms: ['cap', 'hat', 'beanie', 'টুপি'] },
  // Footwear & Bags
  { term: 'juta', synonyms: ['shoes', 'sneakers', 'sandal', 'heels', 'loafer', 'জুতা'] },
  { term: 'juto', synonyms: ['shoes', 'sneakers', 'sandal', 'জুতা'] },
  { term: 'sendel', synonyms: ['sandal', 'slipper', 'flip flop', 'heels', 'স্যান্ডেল'] },
  { term: 'choti', synonyms: ['slipper', 'sandal', 'slide', 'চটি'] },
  { term: 'snikar', synonyms: ['sneakers', 'shoes', 'running shoes', 'স্নিকার্স'] },
  { term: 'beg', synonyms: ['bag', 'handbag', 'backpack', 'tote', 'purse', 'ব্যাগ'] },
  { term: 'pars', synonyms: ['purse', 'wallet', 'clutch', 'handbag', 'পার্স'] },
  { term: 'manibag', synonyms: ['wallet', 'money bag', 'card holder', 'মানিব্যাগ'] },
  { term: 'manibeg', synonyms: ['wallet', 'money bag', 'card holder', 'মানিব্যাগ'] },
  { term: 'bekpek', synonyms: ['backpack', 'school bag', 'travel bag', 'ব্যাকপ্যাক'] },
  // Jewelry, Watches & Accessories
  { term: 'ghori', synonyms: ['watch', 'clock', 'alarm clock', 'smartwatch', 'wall clock', 'ঘড়ি'] },
  { term: 'ghari', synonyms: ['watch', 'clock', 'alarm clock', 'ঘড়ি'] },
  { term: 'gori', synonyms: ['watch', 'clock', 'alarm clock', 'smartwatch', 'ঘড়ি'] },
  { term: 'watch', synonyms: ['ghori', 'clock', 'smartwatch', 'wrist watch', 'ঘড়ি'] },
  { term: 'clock', synonyms: ['ghori', 'alarm clock', 'wall clock', 'table clock', 'ঘড়ি'] },
  { term: 'alaram', synonyms: ['alarm clock', 'clock', 'ghori', 'table clock', 'অ্যালার্ম ঘড়ি'] },
  { term: 'choshma', synonyms: ['sunglasses', 'glasses', 'eyewear', 'spectacles', 'চশমা'] },
  { term: 'cosma', synonyms: ['sunglasses', 'glasses', 'eyewear', 'চশমা'] },
  { term: 'sanglas', synonyms: ['sunglasses', 'eyewear', 'চশমা'] },
  { term: 'goyna', synonyms: ['jewelry', 'ornaments', 'necklace', 'earrings', 'ring', 'গহনা'] },
  { term: 'gohona', synonyms: ['jewelry', 'ornaments', 'necklace', 'earrings', 'গহনা'] },
  { term: 'kaner', synonyms: ['earrings', 'earring', 'jhumka', 'studs', 'কানের দুল'] },
  { term: 'dul', synonyms: ['earrings', 'jhumka', 'drops', 'কানের দুল'] },
  { term: 'jhumka', synonyms: ['earrings', 'jhumko', 'ornaments', 'ঝুমকা'] },
  { term: 'golar', synonyms: ['necklace', 'pendant', 'choker', 'chain', 'গলার হার'] },
  { term: 'har', synonyms: ['necklace', 'pendant', 'jewelry', 'হার'] },
  { term: 'angti', synonyms: ['ring', 'finger ring', 'jewelry', 'আংটি'] },
  { term: 'churi', synonyms: ['bangle', 'bangles', 'bracelet', 'চুড়ি'] },
  { term: 'bala', synonyms: ['bangle', 'bracelet', 'কঙ্কণ'] },
  { term: 'payel', synonyms: ['anklet', 'nupur', 'jewelry', 'পায়েল'] },
  { term: 'nupur', synonyms: ['anklet', 'payel', 'নূপুর'] },
  { term: 'bela', synonyms: ['belt', 'leather belt', 'বেল্ট'] },
  // Home, Kitchen, Living & Appliances
  { term: 'bichana', synonyms: ['bedsheet', 'bed sheet', 'pillow', 'comforter', 'বিছানার চাদর'] },
  { term: 'chador', synonyms: ['bedsheet', 'shawl', 'blanket', 'চাদর'] },
  { term: 'balish', synonyms: ['pillow', 'cushion', 'pillow cover', 'বালিশ'] },
  { term: 'kombol', synonyms: ['blanket', 'comforter', 'quilt', 'কম্বল'] },
  { term: 'porda', synonyms: ['curtain', 'window curtain', 'drape', 'পর্দা'] },
  { term: 'gamcha', synonyms: ['towel', 'bath towel', 'গামছা'] },
  { term: 'towale', synonyms: ['towel', 'bath towel', 'hand towel', 'তোয়ালে'] },
  { term: 'ayna', synonyms: ['mirror', 'vanity mirror', 'led mirror', 'আয়না'] },
  { term: 'bati', synonyms: ['lamp', 'light', 'bowl', 'table lamp', 'বাতি'] },
  { term: 'lait', synonyms: ['light', 'lamp', 'led light', 'night lamp', 'লাইট'] },
  { term: 'fan', synonyms: ['mini fan', 'rechargeable fan', 'table fan', 'ফ্যান'] },
  { term: 'botol', synonyms: ['bottle', 'water bottle', 'flask', 'thermos', 'বোতল'] },
  { term: 'mog', synonyms: ['mug', 'coffee mug', 'cup', 'tumbler', 'মগ'] },
  { term: 'kap', synonyms: ['cup', 'mug', 'tea set', 'কাপ'] },
  { term: 'glas', synonyms: ['glass', 'tumbler', 'water glass', 'গ্লাস'] },
  { term: 'plet', synonyms: ['plate', 'dinner set', 'dish', 'প্লেট'] },
  { term: 'chamoch', synonyms: ['spoon', 'cutlery', 'fork', 'চামচ'] },
  { term: 'churi kachi', synonyms: ['knife', 'kitchen knife', 'scissors', 'ছুরি'] },
  { term: 'korai', synonyms: ['pan', 'frying pan', 'wok', 'cookware', 'কড়াই'] },
  { term: 'hari', synonyms: ['pot', 'cookware', 'rice cooker', 'হাঁড়ি'] },
  { term: 'blender', synonyms: ['juicer', 'mixer', 'grinder', 'smoothie maker', 'ব্লেন্ডার'] },
  { term: 'ketli', synonyms: ['kettle', 'electric kettle', 'tea kettle', 'কেটলি'] },
  { term: 'istri', synonyms: ['iron', 'steam iron', 'garment steamer', 'ইস্ত্রি'] },
  { term: 'baksa', synonyms: ['box', 'storage box', 'organizer', 'lunch box', 'বাক্স'] },
  { term: 'organaizar', synonyms: ['organizer', 'makeup organizer', 'storage box', 'অর্গানাইজার'] },
  { term: 'jhuri', synonyms: ['basket', 'laundry basket', 'storage', 'ঝুড়ি'] },
  { term: 'ful', synonyms: ['flower', 'artificial flower', 'vase', 'decor', 'ফুল'] },
  { term: 'fuldani', synonyms: ['vase', 'flower pot', 'home decor', 'ফুলদানি'] },
  { term: 'mombati', synonyms: ['candle', 'scented candle', 'aromatherapy', 'মোমবাতি'] },
  { term: 'chata', synonyms: ['umbrella', 'folding umbrella', 'ছাতা'] },
  { term: 'tala', synonyms: ['lock', 'padlock', 'smart lock', 'তালা'] },
  // Electronics, Mobile & Tech Accessories
  { term: 'mobail', synonyms: ['mobile', 'phone', 'smartphone', 'mobile accessories', 'মোবাইল'] },
  { term: 'fon', synonyms: ['phone', 'mobile', 'smartphone', 'ফোন'] },
  { term: 'kavar', synonyms: ['cover', 'phone case', 'back cover', 'কভার'] },
  { term: 'charjar', synonyms: ['charger', 'fast charger', 'adapter', 'cable', 'চার্জার'] },
  { term: 'kebol', synonyms: ['cable', 'usb cable', 'type-c', 'lightning cable', 'কেবল'] },
  { term: 'pawarbank', synonyms: ['power bank', 'powerbank', 'portable charger', 'পাওয়ার ব্যাংক'] },
  { term: 'hedfon', synonyms: ['headphone', 'earphone', 'earbuds', 'neckband', 'হেডফোন'] },
  { term: 'iarfon', synonyms: ['earphone', 'earbuds', 'tws', 'headphone', 'ইয়ারফোন'] },
  { term: 'iarbad', synonyms: ['earbuds', 'tws', 'airpods', 'bluetooth earphone', 'ইয়ারবাড'] },
  { term: 'spikar', synonyms: ['speaker', 'bluetooth speaker', 'soundbox', 'স্পিকার'] },
  { term: 'smartwatch', synonyms: ['smart watch', 'ghori', 'fitness band', 'স্মার্টওয়াচ'] },
  { term: 'maus', synonyms: ['mouse', 'wireless mouse', 'gaming mouse', 'মাউস'] },
  { term: 'kibord', synonyms: ['keyboard', 'wireless keyboard', 'gaming keyboard', 'কীবোর্ড'] },
  { term: 'leptop', synonyms: ['laptop', 'laptop bag', 'laptop stand', 'ল্যাপটপ'] },
  { term: 'kemera', synonyms: ['camera', 'webcam', 'ring light', 'tripod', 'ক্যামেরা'] },
  { term: 'traipod', synonyms: ['tripod', 'selfie stick', 'phone stand', 'ট্রাইপড'] },
  { term: 'ringlait', synonyms: ['ring light', 'studio light', 'led light', 'রিং লাইট'] },
  { term: 'trimar', synonyms: ['trimmer', 'shaver', 'grooming', 'beard trimmer', 'ট্রিমার'] },
  // Health, Wellness, Baby & Kids
  { term: 'beby', synonyms: ['baby', 'kids', 'infant', 'diaper', 'baby care', 'বেবি'] },
  { term: 'bacha', synonyms: ['baby', 'kids', 'children', 'toys', 'বাচ্চা'] },
  { term: 'khelna', synonyms: ['toy', 'toys', 'kids toy', 'doll', 'puzzle', 'খেলনা'] },
  { term: 'putul', synonyms: ['doll', 'plush', 'teddy', 'toy', 'পুতুল'] },
  { term: 'tady', synonyms: ['teddy', 'teddy bear', 'soft toy', 'plush', 'টেডি'] },
  { term: 'daipar', synonyms: ['diaper', 'baby diaper', 'wipes', 'ডায়াপার'] },
  { term: 'fider', synonyms: ['feeder', 'baby bottle', 'feeding bottle', 'ফিডার'] },
  { term: 'vitamin', synonyms: ['supplement', 'multivitamin', 'collagen', 'omega', 'ভিটামিন'] },
  { term: 'masajar', synonyms: ['massager', 'face roller', 'gua sha', 'jade roller', 'ম্যাসাজার'] },
  { term: 'ojon', synonyms: ['weight scale', 'digital scale', 'fitness', 'ওজন মাপার মেশিন'] },
  // Food, Grocery, Tea & Coffee
  { term: 'cha', synonyms: ['tea', 'green tea', 'milk tea', 'matcha', 'চা'] },
  { term: 'kofi', synonyms: ['coffee', 'instant coffee', 'espresso', 'cappuccino', 'কফি'] },
  { term: 'modhu', synonyms: ['honey', 'pure honey', 'raw honey', 'মধু'] },
  { term: 'khejur', synonyms: ['dates', 'ajwa', 'mariyam', 'খেজুর'] },
  { term: 'badam', synonyms: ['nuts', 'almond', 'cashew', 'peanut', 'বাদাম'] },
  { term: 'choklet', synonyms: ['chocolate', 'dark chocolate', 'candy', 'gift box', 'চকলেট'] },
  { term: 'biskut', synonyms: ['biscuit', 'cookies', 'snacks', 'বিস্কুট'] },
  { term: 'mosla', synonyms: ['spices', 'masala', 'seasoning', 'মসলা'] },
  { term: 'ghi', synonyms: ['ghee', 'pure ghee', 'butter', 'ঘি'] },
  // Gifts, Stationery & Seasonal
  { term: 'gift', synonyms: ['gift box', 'combo', 'hamper', 'present', 'উপহার'] },
  { term: 'upohar', synonyms: ['gift', 'gift box', 'present', 'উপহার'] },
  { term: 'kombo', synonyms: ['combo', 'bundle', 'set', 'pack', 'কম্বো'] },
  { term: 'ofar', synonyms: ['offer', 'deal', 'discount', 'sale', 'flash sale', 'অফার'] },
  { term: 'char', synonyms: ['discount', 'sale', 'offer', 'ছাড়'] },
  { term: 'kolom', synonyms: ['pen', 'stationery', 'marker', 'কলম'] },
  { term: 'khata', synonyms: ['notebook', 'diary', 'journal', 'planner', 'খাতা'] },
  { term: 'dairi', synonyms: ['diary', 'notebook', 'journal', 'ডায়েরি'] },
  { term: 'boi', synonyms: ['book', 'books', 'novel', 'বই'] },
  { term: 'eid', synonyms: ['eid collection', 'festive', 'gift', 'panjabi', 'saree', 'ঈদ'] },
  { term: 'shit', synonyms: ['winter', 'hoodie', 'jacket', 'lotion', 'blanket', 'শীত'] },
  { term: 'gorom', synonyms: ['summer', 'sunscreen', 'fan', 'cotton', 'গরম'] },
  { term: 'bristi', synonyms: ['rain', 'umbrella', 'raincoat', 'waterproof', 'বৃষ্টি'] },
  // Bangla Unicode direct keywords → English product titles
  { term: 'ঘড়ি', synonyms: ['watch', 'clock', 'alarm clock', 'smartwatch', 'ghori'], locale: 'bn' },
  { term: 'নখ', synonyms: ['nail', 'nails', 'press-on nails', 'nokh'], locale: 'bn' },
  { term: 'লিপস্টিক', synonyms: ['lipstick', 'lip tint', 'lip gloss', 'lip balm'], locale: 'bn' },
  { term: 'ক্রিম', synonyms: ['cream', 'moisturizer', 'day cream', 'night cream'], locale: 'bn' },
  { term: 'লোশন', synonyms: ['lotion', 'body lotion', 'moisturizer'], locale: 'bn' },
  { term: 'সিরাম', synonyms: ['serum', 'face serum', 'vitamin c', 'niacinamide'], locale: 'bn' },
  { term: 'সানস্ক্রিন', synonyms: ['sunscreen', 'sunblock', 'spf'], locale: 'bn' },
  { term: 'শ্যাম্পু', synonyms: ['shampoo', 'hair wash', 'hair care'], locale: 'bn' },
  { term: 'পারফিউম', synonyms: ['perfume', 'fragrance', 'body mist', 'attar'], locale: 'bn' },
  { term: 'জুতা', synonyms: ['shoes', 'sneakers', 'sandal', 'heels'], locale: 'bn' },
  { term: 'ব্যাগ', synonyms: ['bag', 'handbag', 'backpack', 'purse', 'tote'], locale: 'bn' },
  { term: 'জামা', synonyms: ['dress', 'tops', 'kurti', 'shirt', 'clothing'], locale: 'bn' },
  { term: 'শাড়ি', synonyms: ['saree', 'sari', 'shari'], locale: 'bn' },
  { term: 'চশমা', synonyms: ['sunglasses', 'glasses', 'eyewear'], locale: 'bn' },
  { term: 'গহনা', synonyms: ['jewelry', 'ornaments', 'necklace', 'earrings'], locale: 'bn' },
  { term: 'কানের দুল', synonyms: ['earrings', 'jhumka', 'studs'], locale: 'bn' },
  { term: 'মাস্ক', synonyms: ['sheet mask', 'face mask', 'mask'], locale: 'bn' },
  { term: 'ফেসওয়াশ', synonyms: ['facewash', 'face wash', 'cleanser'], locale: 'bn' },
  { term: 'উপহার', synonyms: ['gift', 'gift box', 'combo'], locale: 'bn' },
  { term: 'খেলনা', synonyms: ['toys', 'toy', 'doll', 'kids'], locale: 'bn' },
  { term: 'বোতল', synonyms: ['bottle', 'water bottle', 'flask'], locale: 'bn' },
  { term: 'চাদর', synonyms: ['bedsheet', 'bed sheet', 'shawl', 'blanket'], locale: 'bn' },
  { term: 'বালিশ', synonyms: ['pillow', 'cushion'], locale: 'bn' },
  { term: 'আয়না', synonyms: ['mirror', 'vanity mirror'], locale: 'bn' },
  { term: 'ছাতা', synonyms: ['umbrella'], locale: 'bn' },
  { term: 'হেডফোন', synonyms: ['headphone', 'earphone', 'earbuds'], locale: 'bn' },
  { term: 'চার্জার', synonyms: ['charger', 'adapter', 'cable'], locale: 'bn' },
  { term: 'মধু', synonyms: ['honey', 'pure honey'], locale: 'bn' },
  { term: 'চকলেট', synonyms: ['chocolate', 'candy'], locale: 'bn' },
  { term: 'কফি', synonyms: ['coffee', 'espresso'], locale: 'bn' },
  // Common English typo aliases
  { term: 'perfum', synonyms: ['perfume', 'fragrance', 'body mist'] },
  { term: 'shampo', synonyms: ['shampoo', 'hair wash'] },
  { term: 'moisturiser', synonyms: ['moisturizer', 'cream', 'lotion'] },
  { term: 'suncreen', synonyms: ['sunscreen', 'sunblock', 'spf'] },
  { term: 'lipstic', synonyms: ['lipstick', 'lip tint'] },
  { term: 'eyelinar', synonyms: ['eyeliner', 'kajal'] },
  { term: 'maskara', synonyms: ['mascara', 'eyelash'] },
  { term: 'konsilar', synonyms: ['concealer', 'foundation'] },
  { term: 'sneker', synonyms: ['sneakers', 'shoes'] },
  { term: 'sunglas', synonyms: ['sunglasses', 'eyewear'] },
  { term: 'neklace', synonyms: ['necklace', 'pendant', 'jewelry'] },
  { term: 'earing', synonyms: ['earrings', 'earring', 'jhumka'] },
  { term: 'braclet', synonyms: ['bracelet', 'bangle'] },
  { term: 'walet', synonyms: ['wallet', 'purse'] },
  { term: 'bakpack', synonyms: ['backpack', 'bag'] },
  { term: 'kichen', synonyms: ['kitchen', 'cookware', 'home'] },
  { term: 'bedshit', synonyms: ['bedsheet', 'bed sheet'] },
  { term: 'pilo', synonyms: ['pillow', 'cushion'] },
  { term: 'towl', synonyms: ['towel', 'bath towel'] },
  { term: 'botle', synonyms: ['bottle', 'water bottle', 'flask'] },
  { term: 'cosmetic', synonyms: ['cosmetics', 'makeup', 'beauty', 'skincare'] },
  { term: 'skincar', synonyms: ['skincare', 'skin care', 'serum', 'cream'] },
  { term: 'haircar', synonyms: ['hair care', 'shampoo', 'hair oil'] },
  { term: 'ornament', synonyms: ['ornaments', 'jewelry', 'earrings', 'necklace'] },
  { term: 'jewelery', synonyms: ['jewelry', 'ornaments', 'necklace', 'earrings'] },
  { term: 'jwellery', synonyms: ['jewelry', 'ornaments', 'necklace', 'earrings'] },
  { term: 'bangles', synonyms: ['bangle', 'bracelet', 'churi'] },
  { term: 'presson', synonyms: ['press-on', 'press-on nails', 'nails', 'nokh'] },
  { term: 'glos', synonyms: ['lip gloss', 'gloss', 'lipstick'] },
  { term: 'tint', synonyms: ['lip tint', 'cheek tint', 'lipstick', 'blush'] },
  { term: 'mist', synonyms: ['body mist', 'face mist', 'perfume', 'toner'] },
  { term: 'clenser', synonyms: ['cleanser', 'face wash', 'facewash'] },
  { term: 'exfoliate', synonyms: ['scrub', 'exfoliator', 'peeling'] },
  { term: 'retinol', synonyms: ['serum', 'anti aging', 'night cream'] },
  { term: 'hyaluronic', synonyms: ['serum', 'hydrating', 'moisturizer'] },
  { term: 'niacinamid', synonyms: ['niacinamide', 'serum', 'brightening'] },
  { term: 'vitaminc', synonyms: ['vitamin c', 'serum', 'brightening'] },
  { term: 'salicilic', synonyms: ['salicylic', 'acne', 'cleanser'] },
  { term: 'alovera', synonyms: ['aloe vera', 'gel', 'soothing'] },
  { term: 'rosewater', synonyms: ['rose water', 'toner', 'gulab jal'] },
  { term: 'golapjol', synonyms: ['rose water', 'toner', 'গোলাপজল'] },
  { term: 'multani', synonyms: ['clay mask', 'multani mati', 'face pack'] },
  { term: 'ubtan', synonyms: ['face pack', 'brightening', 'scrub'] },
  { term: 'kajal', synonyms: ['eyeliner', 'kajol', 'kohl'] },
  { term: 'mehedi', synonyms: ['henna', 'mehndi', 'মেহেদী'] },
  { term: 'bindi', synonyms: ['tip', 'forehead bindi', 'টিপ'] },
  { term: 'tip', synonyms: ['bindi', 'ornaments', 'টিপ'] },
  { term: 'shindoor', synonyms: ['sindoor', 'vermilion', 'সিঁদুর'] },
  { term: 'alta', synonyms: ['red dye', 'bridal', 'আলতা'] },
  { term: 'bridal', synonyms: ['wedding', 'biye', 'jewelry', 'makeup'] },
  { term: 'biye', synonyms: ['wedding', 'bridal', 'gift', 'saree', 'jewelry'] },
];

let seededInProcess = false;

export async function ensureDefaultSynonymsSeeded(): Promise<number> {
  if (seededInProcess) return 0;
  try {
    const count = await prisma.searchSynonym.count();
    if (count >= 50) {
      seededInProcess = true;
      return 0;
    }
    let inserted = 0;
    for (const item of DEFAULT_BANGLISH_SYNONYMS) {
      const term = item.term.trim().toLowerCase();
      if (!term) continue;
      const id = `syn_${Buffer.from(term).toString('hex').slice(0, 26)}`;
      try {
        await prisma.searchSynonym.upsert({
          where: { term },
          create: {
            id,
            term,
            synonyms: item.synonyms,
            locale: item.locale || 'banglish',
            active: true,
          },
          update: {},
        });
        inserted += 1;
      } catch { /* ignore duplicate race */ }
    }
    seededInProcess = true;
    await invalidateSynonymCache();
    return inserted;
  } catch (err) {
    console.warn('[banglishSearch] seed skipped:', (err as Error)?.message);
    return 0;
  }
}

export async function invalidateSynonymCache(): Promise<void> {
  try {
    const redis = await getRedisClient();
    await redis.del(SYNONYM_CACHE_KEY);
  } catch { /* non-fatal */ }
}

export async function loadActiveSynonymsMap(): Promise<Map<string, string[]>> {
  try {
    const redis = await getRedisClient();
    const cached = await redis.get(SYNONYM_CACHE_KEY);
    if (cached) {
      const entries = JSON.parse(cached) as Array<[string, string[]]>;
      return new Map(entries);
    }
  } catch { /* non-fatal */ }

  await ensureDefaultSynonymsSeeded();

  const rows = await prisma.searchSynonym
    .findMany({ where: { active: true }, select: { term: true, synonyms: true } })
    .catch(() => []);

  const map = new Map<string, string[]>();
  for (const r of rows) {
    map.set(r.term.toLowerCase(), (r.synonyms || []).map((s) => s.toLowerCase()).filter(Boolean));
  }

  try {
    const redis = await getRedisClient();
    await redis.setEx(SYNONYM_CACHE_KEY, SYNONYM_CACHE_TTL, JSON.stringify([...map.entries()]));
  } catch { /* non-fatal */ }

  return map;
}

/**
 * Expands a user query using Banglish/EN/BN synonyms (exact term, token match, and light prefix match).
 */
export async function expandSearchTerms(rawQuery: string): Promise<string[]> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = new Set<string>([q]);
  const synMap = await loadActiveSynonymsMap();

  const addMatches = (token: string) => {
    const direct = synMap.get(token);
    if (direct) direct.forEach((s) => terms.add(s));
    if (token.length >= 3) {
      for (const [key, vals] of synMap.entries()) {
        if (key === token) continue;
        if (key.startsWith(token) || (token.length >= 4 && key.includes(token))) {
          vals.slice(0, 4).forEach((s) => terms.add(s));
        }
        if (terms.size >= 14) break;
      }
    }
  };

  addMatches(q);
  for (const part of q.split(/\s+/).filter((p) => p.length >= 2)) {
    terms.add(part);
    addMatches(part);
    if (terms.size >= 16) break;
  }

  return [...terms].slice(0, 16);
}

export interface SmartProductHit {
  id: string;
  titleEn: string;
  titleBn: string;
  brand: string | null;
  sku: string | null;
  price: number;
  compareAt: number | null;
  stock: number;
  status: string;
  image: string | null;
  score: number;
}

/**
 * Direct PostgreSQL pg_trgm + Banglish synonym smart search.
 * Used by Storefront Web, Storefront Mobile App, Admin CRM Web, and Admin CRM Mobile App.
 */
export async function runBanglishSmartSearch(opts: {
  query: string;
  limit?: number;
  offset?: number;
  includeAllStatuses?: boolean;
  categoryId?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: string;
}): Promise<{ items: SmartProductHit[]; total: number; expandedTerms: string[] }> {
  const rawQ = opts.query.trim();
  const limit = Math.min(60, Math.max(1, opts.limit || 20));
  const offset = Math.max(0, opts.offset || 0);
  const expandedTerms = await expandSearchTerms(rawQ);

  if (expandedTerms.length === 0) {
    return { items: [], total: 0, expandedTerms: [] };
  }

  const patterns = expandedTerms.map((t) => `%${t}%`);
  const statusFilter = opts.includeAllStatuses ? `1=1` : `p.status = 'active'`;
  const primaryTerm = rawQ.toLowerCase();

  try {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: string;
        title_en: string;
        title_bn: string;
        brand_name: string | null;
        sku: string | null;
        price: number | null;
        compare_at: number | null;
        stock: number;
        status: string;
        image: string | null;
        score: number;
        total_count: bigint;
      }>
    >(
      `
      WITH matched AS (
        SELECT
          p.id,
          p.title_en,
          p.title_bn,
          COALESCE(b.name_en, p.brand) AS brand_name,
          p.sku,
          pp.price::float AS price,
          pp.compare_at::float AS compare_at,
          p.stock,
          p.status,
          (
            SELECT pa.url FROM product_assets pa
            WHERE pa.product_id = p.id AND pa.asset_type = 'image'
            ORDER BY pa.is_primary DESC, pa.sort_order ASC
            LIMIT 1
          ) AS image,
          GREATEST(
            similarity(LOWER(COALESCE(p.title_en, '')), $1),
            similarity(LOWER(COALESCE(p.title_bn, '')), $1),
            similarity(LOWER(COALESCE(b.name_en, p.brand, '')), $1),
            similarity(LOWER(COALESCE(p.sku, '')), $1),
            CASE WHEN LOWER(p.title_en) LIKE $2 THEN 0.95 ELSE 0 END,
            CASE WHEN LOWER(p.title_en) ILIKE ANY($3::text[]) THEN 0.82 ELSE 0 END,
            CASE WHEN LOWER(COALESCE(p.title_bn, '')) ILIKE ANY($3::text[]) THEN 0.80 ELSE 0 END,
            CASE WHEN LOWER(COALESCE(b.name_en, p.brand, '')) ILIKE ANY($3::text[]) THEN 0.72 ELSE 0 END,
            CASE WHEN LOWER(COALESCE(p.sku, '')) ILIKE ANY($3::text[]) THEN 0.85 ELSE 0 END,
            CASE WHEN EXISTS (
              SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
              WHERE pt.product_id = p.id
                AND (LOWER(t.name_en) ILIKE ANY($3::text[]) OR LOWER(t.name_bn) ILIKE ANY($3::text[]))
            ) THEN 0.78 ELSE 0 END,
            CASE WHEN EXISTS (
              SELECT 1 FROM product_category_map pcm JOIN categories c ON c.id = pcm.category_id
              WHERE pcm.product_id = p.id
                AND (LOWER(c.name_en) ILIKE ANY($3::text[]) OR LOWER(c.name_bn) ILIKE ANY($3::text[]))
            ) THEN 0.65 ELSE 0 END
          )::float AS score,
          p.created_at
        FROM products p
        LEFT JOIN brands b ON b.id = p.brand_id
        LEFT JOIN product_pricing pp ON pp.product_id = p.id AND pp.customer_type = 'retail'
        WHERE ${statusFilter}
          ${opts.inStockOnly ? 'AND p.stock > 0' : ''}
          ${opts.brand ? `AND LOWER(COALESCE(b.name_en, p.brand, '')) = LOWER($4)` : ''}
          ${opts.minPrice != null ? `AND COALESCE(pp.price, 0) >= ${Number(opts.minPrice)}` : ''}
          ${opts.maxPrice != null ? `AND COALESCE(pp.price, 0) <= ${Number(opts.maxPrice)}` : ''}
          ${
            opts.categoryId
              ? `AND EXISTS (SELECT 1 FROM product_category_map pcm2 WHERE pcm2.product_id = p.id AND pcm2.category_id = '${opts.categoryId.replace(/'/g, '')}')`
              : ''
          }
          AND (
            LOWER(p.title_en) ILIKE ANY($3::text[])
            OR LOWER(COALESCE(p.title_bn, '')) ILIKE ANY($3::text[])
            OR LOWER(COALESCE(b.name_en, p.brand, '')) ILIKE ANY($3::text[])
            OR LOWER(COALESCE(p.sku, '')) ILIKE ANY($3::text[])
            OR similarity(LOWER(COALESCE(p.title_en, '')), $1) > 0.22
            OR similarity(LOWER(COALESCE(p.title_bn, '')), $1) > 0.22
            OR similarity(LOWER(COALESCE(b.name_en, p.brand, '')), $1) > 0.25
            OR EXISTS (
              SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
              WHERE pt.product_id = p.id
                AND (
                  LOWER(t.name_en) ILIKE ANY($3::text[])
                  OR LOWER(t.name_bn) ILIKE ANY($3::text[])
                  OR similarity(LOWER(t.name_en), $1) > 0.28
                )
            )
            OR EXISTS (
              SELECT 1 FROM product_category_map pcm JOIN categories c ON c.id = pcm.category_id
              WHERE pcm.product_id = p.id
                AND (LOWER(c.name_en) ILIKE ANY($3::text[]) OR LOWER(c.name_bn) ILIKE ANY($3::text[]))
            )
          )
      )
      SELECT *, COUNT(*) OVER() AS total_count
      FROM matched
      ORDER BY
        ${
          opts.sort === 'price_asc'
            ? 'price ASC NULLS LAST, score DESC'
            : opts.sort === 'price_desc'
              ? 'price DESC NULLS LAST, score DESC'
              : opts.sort === 'newest'
                ? 'created_at DESC, score DESC'
                : 'score DESC, created_at DESC'
        }
      LIMIT ${limit} OFFSET ${offset}
      `,
      ...(opts.brand ? [primaryTerm, `${primaryTerm}%`, patterns, opts.brand] : [primaryTerm, `${primaryTerm}%`, patterns]),
    );

    const total = rows.length > 0 ? Number(rows[0].total_count || rows.length) : 0;
    return {
      items: rows.map((r) => ({
        id: r.id,
        titleEn: r.title_en,
        titleBn: r.title_bn,
        brand: r.brand_name,
        sku: r.sku,
        price: Number(r.price || 0),
        compareAt: r.compare_at != null ? Number(r.compare_at) : null,
        stock: Number(r.stock || 0),
        status: r.status,
        image: r.image,
        score: Number(r.score || 0),
      })),
      total,
      expandedTerms,
    };
  } catch (err) {
    console.warn('[banglishSearch] query fallback:', (err as Error)?.message);
    return { items: [], total: 0, expandedTerms };
  }
}
