// Dairy catering menu, Hebrew only, served at /he/catering/.
// Every tray is built from what the kitchen already has (dough, Gad mozzarella, house sauce,
// pastas, salad bar) or from ready-made items that only need filling (store-bought borekas,
// mini croissants). Prices live here alone: the page and its Menu schema both read them.

import business from '../business/config.json';

export const cateringPath = '/he/catering/';
export const cateringPublished = '2026-12-14';

export interface CateringItem {
  id: string;
  name: string;
  description: string;
  /** What arrives: units or servings, shown next to the price. */
  size: string;
  price: number;
  /** Short options line, e.g. fillings to pick from. */
  options?: string;
  tag?: string;
}

export interface CateringSection {
  id: string;
  title: string;
  note: string;
  items: CateringItem[];
}

export const cateringSections: CateringSection[] = [
  {
    id: 'filled',
    title: 'מאפים במילוי',
    note: 'בורקס וקרואסונים טריים, פתוחים וממולאים ביד לפני היציאה.',
    items: [
      {
        id: 'borekas-egg',
        name: 'בורקס במילוי ביצה',
        description: 'בורקס גבינה פריך במילוי ביצה קשה פרוסה, עגבנייה, מלפפון חמוץ ומטבוחה עדינה. הקלאסיקה של כל אירוח.',
        size: '20 יחידות',
        price: 149,
        tag: 'הכי מבוקש',
      },
      {
        id: 'borekas-mix',
        name: 'מגש בורקס ממולא בשני מילויים',
        description: 'חצי מגש מכל מילוי, כדי שכל אחד ימצא את שלו.',
        size: '20 יחידות',
        price: 159,
        options: 'בוחרים שניים: ביצה ומטבוחה · סלט טונה · בולגרית, עגבנייה וזעתר · חציל קלוי וביצה',
      },
      {
        id: 'croissants',
        name: 'מיני קרואסונים ממולאים',
        description: 'קרואסוני חמאה קטנים במילויים חלביים צבעוניים.',
        size: '20 יחידות',
        price: 169,
        options: 'סלט ביצים ועירית · טונה ומלפפון · גבינת שמנת וירקות · פסטו, מוצרלה ועגבנייה',
      },
    ],
  },
  {
    id: 'oven',
    title: 'מהתנור שלנו',
    note: 'אותו בצק בהתפחה של 24 שעות ומוצרלה 22% של גד, בגרסת אירוח.',
    items: [
      {
        id: 'mini-pizzas',
        name: 'מגש מיני פיצות',
        description: 'פיצות אישיות קטנות ברוטב הבית ומוצרלה של גד. ילדים ומבוגרים חוטפים ראשונים.',
        size: '24 יחידות',
        price: 149,
        options: 'מרגריטה, או עם עד שתי תוספות: זיתים, תירס, פטריות, בצל סגול, עגבנייה',
        tag: 'הדגל שלנו',
      },
      {
        id: 'focaccia',
        name: 'פוקאצ׳ות מתובלות',
        description: 'ארבעה טעמים חתוכים לריבועים: שום וזעתר, רוזמרין ומלח גס, עגבניות שרי וזיתים, בצל סגול. מגיע עם שלושה מטבלים: פסטו, שמנת שום ורוטב עגבניות.',
        size: '32 ריבועים',
        price: 129,
      },
      {
        id: 'focaccia-sandwich',
        name: 'כריכוני פוקאצ׳ה',
        description: 'פוקאצ׳ה רכה פרוסה וממולאת במוצרלה, עגבנייה, פסטו ועלי בייבי, או בבולגרית, מלפפון וזיתים.',
        size: '16 כריכונים',
        price: 179,
      },
      {
        id: 'garlic-sticks',
        name: 'מקלות שום וגבינה',
        description: 'רצועות בצק אפויות עם חמאת שום ומוצרלה מומסת, ליד רוטב עגבניות לטבילה.',
        size: '30 יחידות',
        price: 89,
      },
    ],
  },
  {
    id: 'bruschetta',
    title: 'ברוסקטות',
    note: 'פרוסות באגט קלויות בתנור עם שמן זית, ועליהן תוספת נדיבה. כל מגש מגיע עם 20 יחידות.',
    items: [
      {
        id: 'bruschetta-mix',
        name: 'מגש ברוסקטות מעורב',
        description: 'בוחרים עד ארבעה טעמים מהרשימה, חמש יחידות מכל טעם. הדרך הכי טובה לטעום הכול.',
        size: '20 יחידות',
        price: 129,
        tag: 'מומלץ',
      },
      {
        id: 'bruschetta-tuna',
        name: 'ברוסקטה טונה',
        description: 'סלט טונה בשמן זית עם בצל סגול, זיתים, עגבנייה ופטרוזיליה.',
        size: '20 יחידות',
        price: 129,
      },
      {
        id: 'bruschetta-pesto',
        name: 'ברוסקטה פסטו',
        description: 'פסטו בזיליקום, מוצרלה של גד וחצאי עגבניות שרי.',
        size: '20 יחידות',
        price: 119,
      },
      {
        id: 'bruschetta-pizza',
        name: 'ברוסקטה פיצה',
        description: 'רוטב הבית ומוצרלה של גד, מושחמת בתנור עם אורגנו וזיתים. פיצה בביס אחד.',
        size: '20 יחידות',
        price: 119,
      },
      {
        id: 'bruschetta-tomato',
        name: 'ברוסקטה עגבניות ובזיליקום',
        description: 'הקלאסיקה האיטלקית: עגבניות קצוצות, שום, בזיליקום ושמן זית.',
        size: '20 יחידות',
        price: 109,
      },
      {
        id: 'bruschetta-mushroom',
        name: 'ברוסקטה פטריות ושמנת',
        description: 'פטריות טריות מוקפצות בשום וטימין, על שכבת שמנת ומוצרלה.',
        size: '20 יחידות',
        price: 129,
      },
      {
        id: 'bruschetta-feta',
        name: 'ברוסקטה בולגרית וזעתר',
        description: 'גבינה בולגרית, עגבנייה, מלפפון, זעתר ושמן זית.',
        size: '20 יחידות',
        price: 119,
      },
      {
        id: 'bruschetta-eggplant',
        name: 'ברוסקטה חציל ולבנה',
        description: 'לבנה עם שמן זית, פרוסות חציל קלוי, צנובר ונענע.',
        size: '20 יחידות',
        price: 119,
      },
    ],
  },
  {
    id: 'pasta',
    title: 'פסטות',
    note: 'מגש אלומיניום גדול, מספיק ל־10 עד 12 סועדים כחלק משולחן.',
    items: [
      {
        id: 'penne-tray',
        name: 'פנה ברוטב לבחירה',
        description: 'פנה ברוטב עגבניות, רוזה או אלפרדו שמנת ופטריות.',
        size: 'מגש גדול',
        price: 169,
      },
      {
        id: 'baked-penne',
        name: 'פנה מוקרמת בתנור',
        description: 'פנה ברוטב רוזה, מכוסה במוצרלה של גד ומושחמת בתנור הפיצה.',
        size: 'מגש גדול',
        price: 189,
        tag: 'חם מהתנור',
      },
      {
        id: 'ravioli-tray',
        name: 'רביולי ברוטב שמנת',
        description: 'רביולי בטטה, פטריות או גבינות ברוטב שמנת עדין.',
        size: 'מגש גדול',
        price: 219,
      },
      {
        id: 'pasta-salad',
        name: 'סלט פסטה פסטו',
        description: 'פסטה קרה עם פסטו, עגבניות שרי, זיתים וקוביות מוצרלה. מוגש קר ומחזיק יפה על השולחן.',
        size: 'מגש גדול',
        price: 149,
      },
    ],
  },
  {
    id: 'salads',
    title: 'סלטים ומגשי גבינות',
    note: 'קערה גדולה ל־10 עד 12 סועדים. הרוטב בצד, כדי שהסלט יגיע טרי.',
    items: [
      {
        id: 'greek-salad',
        name: 'סלט יווני',
        description: 'עגבנייה, מלפפון, פלפל, בצל סגול, זיתים וגבינה בולגרית.',
        size: 'קערה גדולה',
        price: 129,
      },
      {
        id: 'caprese-salad',
        name: 'סלט קפרזה',
        description: 'עגבניות שרי, מוצרלה, עלי בייבי ופסטו.',
        size: 'קערה גדולה',
        price: 139,
      },
      {
        id: 'green-salad',
        name: 'סלט ירוק',
        description: 'חסה, מלפפון, נבטים, פטריות חיות וויניגרט לימון.',
        size: 'קערה גדולה',
        price: 119,
      },
      {
        id: 'cheese-board',
        name: 'מגש גבינות וירקות',
        description: 'בולגרית, גבינה צהובה, לבנה עם זעתר ושמן זית, זיתים וירקות חתוכים, עם פוקאצ׳ה לצד.',
        size: 'ל־10–12 איש',
        price: 179,
      },
    ],
  },
  {
    id: 'sweet',
    title: 'מתוק לסיום',
    note: '',
    items: [
      {
        id: 'nutella-pizza',
        name: 'פיצה נוטלה',
        description: 'בצק הבית אפוי, מרוח בנוטלה ומפוזר באבקת סוכר, חתוך לריבועים קטנים.',
        size: '24 ריבועים',
        price: 89,
      },
    ],
  },
];

export interface CateringPackage {
  id: string;
  name: string;
  guests: string;
  price: number;
  includes: string[];
  tag?: string;
}

// Each package costs a little less than its trays bought one by one.
export const cateringPackages: CateringPackage[] = [
  {
    id: 'small',
    name: 'אירוח קטן',
    guests: '10–12 איש',
    price: 549,
    includes: ['בורקס במילוי ביצה', 'פוקאצ׳ות מתובלות ומטבלים', 'פנה ברוטב לבחירה', 'סלט יווני'],
  },
  {
    id: 'celebration',
    name: 'חגיגה',
    guests: '20–25 איש',
    price: 1090,
    includes: ['מגש בורקס ממולא בשני מילויים', 'מגש ברוסקטות מעורב', 'מגש מיני פיצות', 'כריכוני פוקאצ׳ה', 'פנה מוקרמת בתנור', 'סלט פסטה פסטו', 'סלט יווני', 'פיצה נוטלה'],
    tag: 'הכי משתלם',
  },
  {
    id: 'full',
    name: 'שולחן מלא',
    guests: '35–40 איש',
    price: 1790,
    includes: ['2 מגשי בורקס ממולא', 'מיני קרואסונים ממולאים', 'מגש ברוסקטות מעורב', '2 מגשי מיני פיצות', 'פוקאצ׳ות מתובלות ומטבלים', 'פנה מוקרמת בתנור', 'רביולי ברוטב שמנת', 'סלט יווני וסלט קפרזה', 'מגש גבינות וירקות', 'פיצה נוטלה'],
  },
];

export const cateringTerms = [
  'מזמינים לפחות 48 שעות מראש, בוואטסאפ או בטלפון.',
  'הזמנה מינימלית: 400 ₪.',
  'איסוף עצמי מהפיצרייה או משלוח בכל ראשון לציון ב־25 ₪.',
  'הכול מגיע במגשים חד־פעמיים, מוכן להגשה.',
  `כשר חלבי בהשגחת ${business.kosherSupervision}.`,
];

export const cateringFaq = [
  {
    question: 'כמה מגשים צריך לאירוח?',
    answer: 'כלל אצבע: 3 עד 4 יחידות מאפה לאדם ממכל סוג שמגישים, ומגש פסטה או קערת סלט לכל 10 עד 12 סועדים. לאירוע של 20 איש מתאים בדרך כלל שני מגשי מאפים, מגש מיני פיצות, פסטה וסלט, ובדיוק לשם כך יש חבילת החגיגה.',
  },
  {
    question: 'כמה זמן מראש צריך להזמין?',
    answer: 'לפחות 48 שעות מראש. לאירועים גדולים ולחגים כדאי להזמין מוקדם יותר.',
  },
  {
    question: 'האם הקייטרינג כשר?',
    answer: `כן. הכול חלבי ומוכן במטבח של פיצה וירטואוז, בהשגחת ${business.kosherSupervision}.`,
  },
  {
    question: 'אפשר לשנות מילויים או להרכיב תפריט משלי?',
    answer: 'בטח. בוחרים מגשים מהתפריט, מוסיפים לסל ושולחים לנו בוואטסאפ. נחזור אליכם לאשר את הפרטים ואת שעת האיסוף או המשלוח.',
  },
];
