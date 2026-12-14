// Dairy catering menu, Hebrew only, served at /he/catering/.
// Every tray is built from what the kitchen already has (dough, Gad mozzarella, house sauce,
// pastas, salad bar) or from ready-made items that only need filling (store-bought borekas,
// mini croissants). Prices live here alone: the page and its Menu schema both read them.

import business from '../business/config.json';

export const cateringPath = '/he/catering/';
export const cateringPublished = '2026-12-14';

export interface CateringChoice {
  label: string;
  min: number;
  max: number;
  options: string[];
  /** What the order says when nothing is picked and nothing has to be. */
  none?: string;
}

/** One size of an item, ordered on its own stepper. */
export interface CateringVariant {
  id: string;
  label: string;
  size: string;
  price: number;
}

export interface CateringItem {
  id: string;
  name: string;
  description: string;
  /** What arrives: units or servings, shown next to the price. Ignored when there are variants. */
  size: string;
  price: number;
  /** Sizes sold side by side, e.g. regular and large borekas. */
  variants?: CateringVariant[];
  /** A real choice the customer makes on the page; it travels with the WhatsApp order. */
  choices?: CateringChoice;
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
    note: 'בורקס וקרואסונים טריים, פתוחים וממולאים ביד לפני היציאה. את הבורקס יש בשני גדלים: רגיל, בגודל מאפייה קלאסי של ביס או שניים, וגדול, בורקס שופע שהוא מנה בפני עצמו.',
    items: [
      {
        id: 'borekas-egg',
        name: 'בורקס במילוי ביצה',
        description: 'בורקס גבינה פריך במילוי ביצה קשה פרוסה, עגבנייה ומלפפון חמוץ. הקלאסיקה של כל אירוח.',
        size: '20 יחידות',
        price: 149,
        variants: [
          { id: 'regular', label: 'רגיל', size: '20 יחידות', price: 149 },
          { id: 'large', label: 'גדול', size: '12 יחידות', price: 199 },
        ],
        tag: 'הכי מבוקש',
      },
      {
        id: 'borekas-mix',
        name: 'מגש בורקס ממולא בשני מילויים',
        description: 'חצי מגש מכל מילוי, כדי שכל אחד ימצא את שלו.',
        size: '20 יחידות',
        price: 159,
        variants: [
          { id: 'regular', label: 'רגיל', size: '20 יחידות', price: 159 },
          { id: 'large', label: 'גדול', size: '12 יחידות', price: 209 },
        ],
        choices: { label: 'בוחרים שני מילויים', min: 2, max: 2, options: ['ביצה קשה וחמוצים', 'סלט טונה', 'בולגרית, עגבנייה וזעתר', 'גבינה צהובה ועגבנייה'] },
      },
      {
        id: 'croissants',
        name: 'מיני קרואסונים ממולאים',
        description: 'קרואסוני חמאה קטנים, חמישה מכל מילוי: טונה ומלפפון, גבינת שמנת וירקות, פסטו מוצרלה ועגבנייה, גבינה צהובה ועגבנייה.',
        size: '20 יחידות',
        price: 169,
      },
    ],
  },
  {
    id: 'malawach',
    title: 'מלאווח',
    note: 'מלאווח זהוב ופריך, חתוך לרבעים להגשה נוחה.',
    items: [
      {
        id: 'malawach-tray',
        name: 'מגש מלאווח',
        description: 'מלאווח חם ופריך, ולצידו רסק עגבניות, ביצים קשות וחריף.',
        size: '8 מלאווח · 32 רבעים',
        price: 169,
      },
      {
        id: 'malawach-pizza-tray',
        name: 'מגש מלאווח פיצה',
        description: 'מלאווח ברוטב הבית ומוצרלה של גד, מושחם בתנור. שילוב שאי אפשר להפסיק לאכול.',
        size: '8 מלאווח · 32 רבעים',
        price: 199,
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
        description: 'פיצות אישיות קטנות ברוטב הבית ומוצרלה של גד. בלי תוספות זו מרגריטה, ואפשר להוסיף עד שתיים.',
        size: '24 יחידות',
        price: 149,
        choices: { label: 'תוספות (עד שתיים)', min: 0, max: 2, options: ['זיתים', 'תירס', 'פטריות', 'בצל סגול', 'עגבנייה'], none: 'מרגריטה' },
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
        description: 'פוקאצ׳ה רכה פרוסה וממולאת. חצי מגש מוצרלה, עגבנייה, פסטו ועלי בייבי, וחצי בולגרית, מלפפון וזיתים.',
        size: '16 כריכונים',
        price: 179,
      },
      {
        id: 'garlic-sticks',
        name: 'מקלות שום וגבינה',
        description: 'רצועות בצק אפויות עם חמאת שום ומוצרלה מומסת, ולצידן רוטב עגבניות לטבילה.',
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
        description: 'בוחרים טעם אחד ועד ארבעה טעמים, והמגש מתחלק ביניהם שווה בשווה.',
        size: '20 יחידות',
        price: 129,
        choices: { label: 'בוחרים 1–4 טעמים', min: 1, max: 4, options: ['טונה', 'פסטו', 'פיצה', 'עגבניות ובזיליקום', 'בולגרית וזעתר', 'לבנה וזעתר'] },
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
        id: 'bruschetta-feta',
        name: 'ברוסקטה בולגרית וזעתר',
        description: 'גבינה בולגרית, עגבנייה, מלפפון, זעתר ושמן זית.',
        size: '20 יחידות',
        price: 119,
      },
      {
        id: 'bruschetta-labneh',
        name: 'ברוסקטה לבנה וזעתר',
        description: 'לבנה עם זעתר ושמן זית, ועליה חצאי עגבניות שרי.',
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
        description: 'פנה מבושלת אל דנטה ברוטב שמוכן במקום.',
        size: 'מגש גדול',
        price: 169,
        choices: { label: 'בוחרים רוטב', min: 1, max: 1, options: ['עגבניות', 'רוזה', 'אלפרדו שמנת ופטריות'] },
      },
      {
        id: 'fettuccine-tray',
        name: 'פטוצ׳יני ברוטב לבחירה',
        description: 'רצועות פטוצ׳יני רחבות שסופגות את הרוטב.',
        size: 'מגש גדול',
        price: 179,
        choices: { label: 'בוחרים רוטב', min: 1, max: 1, options: ['אלפרדו שמנת ופטריות', 'רוזה', 'פסטו שמנת', 'עגבניות ובזיליקום'] },
      },
      {
        id: 'ravioli-tray',
        name: 'רביולי ברוטב שמנת',
        description: 'רביולי ממולא ברוטב שמנת עדין.',
        size: 'מגש גדול',
        price: 219,
        choices: { label: 'בוחרים מילוי', min: 1, max: 1, options: ['בטטה', 'פטריות', 'גבינות'] },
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
        description: 'בולגרית, גבינה צהובה, לבנה עם זעתר ושמן זית, זיתים וירקות חתוכים, ולצידם פוקאצ׳ה.',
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
        id: 'chocolate-pizza',
        name: 'פיצה שוקולד',
        description: 'בצק הבית אפוי, מרוח בממרח שוקולד בכשרות בד״ץ ומפוזר באבקת סוכר, חתוך לריבועים קטנים.',
        size: '24 ריבועים',
        price: 89,
        choices: { label: 'בוחרים ממרח', min: 1, max: 1, options: ['שוקולד־אגוזים', 'שוקולד לבן', 'חצי־חצי'] },
      },
      {
        id: 'dubai-pizza',
        name: 'פיצה דובאי',
        description: 'בהשראת שוקולד דובאי: בצק הבית אפוי, ממרח שוקולד, קרם פיסטוק ופירורי קדאיף פריכים מעל.',
        size: '24 ריבועים',
        price: 119,
        tag: 'להיט',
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
    includes: ['מגש בורקס ממולא בשני מילויים', 'מגש ברוסקטות מעורב', 'מגש מיני פיצות', 'כריכוני פוקאצ׳ה', 'פנה ברוטב לבחירה', 'סלט פסטה פסטו', 'סלט יווני', 'פיצה שוקולד'],
    tag: 'הכי משתלם',
  },
  {
    id: 'full',
    name: 'שולחן מלא',
    guests: '35–40 איש',
    price: 1790,
    includes: ['2 מגשי בורקס ממולא', 'מיני קרואסונים ממולאים', 'מגש ברוסקטות מעורב', '2 מגשי מיני פיצות', 'פוקאצ׳ות מתובלות ומטבלים', 'פנה ברוטב לבחירה', 'רביולי ברוטב שמנת', 'סלט יווני וסלט קפרזה', 'מגש גבינות וירקות', 'פיצה שוקולד'],
  },
];

// Shown as a strip under the hero: what goes into every tray.
export const cateringQuality = [
  {
    title: 'רק חומרי גלם איכותיים',
    body: 'שמן זית כתית מעולה, מוצרלה 22% של גד ובצק בהתפחה של 24 שעות. הכול מוכן טרי לכל הזמנה.',
  },
  {
    title: 'כשרות בד״ץ למוצרים',
    body: `העסק בהשגחת ${business.kosherSupervision}, ואנחנו בוחרים מוצרים בכשרות בד״ץ. ביקשתם מוצר מסוים בלי כשרות כזו? נעדכן אתכם מראש.`,
  },
  {
    title: 'ירקות נקיים מחרקים',
    body: 'ירקות עלים מגידול גוש ללא חרקים, וכל הירקות נשטפים ונבדקים ביסודיות.',
  },
];

export const cateringTerms = [
  'מזמינים בדרך כלל 12 שעות מראש, בוואטסאפ או בטלפון.',
  'הזמנה מינימלית: 400 ₪.',
  'איסוף עצמי מהפיצרייה או משלוח בכל ראשון לציון ב־25 ₪.',
  'הכול מגיע במגשים חד־פעמיים, מוכן להגשה.',
  `כשר חלבי בהשגחת ${business.kosherSupervision}, וחומרי הגלם בכשרות בד״ץ.`,
];

// The short line under the category bar, and the fine print at the foot of the page.
export const cateringNotice = 'התמונות להמחשה בלבד · המחירים בש״ח וכוללים מע״מ · מידע על אלרגנים בתחתית העמוד';

export const cateringFinePrint = [
  { title: 'תמונות', body: 'התמונות בעמוד להמחשה בלבד. המנות מוכנות ביד, והמראה, צורת ההגשה, סוג המגש והקישוט עשויים להיות שונים מהמוצג.' },
  { title: 'כמויות וגדלים', body: 'מספרי היחידות, הגדלים ומספר הסועדים הם הערכה. מספר הסועדים תלוי בשאר השולחן ובתיאבון האורחים.' },
  { title: 'מחירים והזמנה', body: 'המחירים בש״ח וכוללים מע״מ, ועשויים להשתנות. הסכום בסל הוא משוער: ההזמנה, המחיר הסופי והמועד נקבעים רק אחרי שנאשר אותם איתכם בוואטסאפ או בטלפון. מנה או מילוי שחסרים במלאי יוחלפו רק בתיאום איתכם.' },
  { title: 'אלרגנים', body: 'המנות מכילות או עלולות להכיל גלוטן (חיטה), חלב, ביצים, שומשום, סויה, אגוזים ובוטנים (כולל פיסטוק ולוז), ודגים (טונה). כל המנות מוכנות במטבח אחד שבו יש את כל אלה, ולכן אין אפשרות להבטיח היעדר עקבות. יש אלרגיה? ספרו לנו לפני ההזמנה.' },
  { title: 'שמירה והגשה', body: 'האוכל מוכן טרי ומיועד להגשה ביום האספקה. מה שלא מוגש מיד יש לשמור בקירור, ולא להשאיר מוצרי חלב, ביצים וסלטים מחוץ לקירור לאורך זמן. מרגע האיסוף או המסירה, האחסון וההגשה באחריות המזמין.' },
  { title: 'כשרות', body: `העסק בהשגחת ${business.kosherSupervision}. חומרי הגלם בכשרות בד״ץ, אלא אם עדכנו אתכם מראש על מוצר אחר.` },
];

/** Range of price per guest across the packages, rounded to whole shekels. */
function perGuestRange() {
  const perGuest = cateringPackages.flatMap((pack) => {
    const [low, high] = pack.guests.match(/\d+/g)!.map(Number);
    return [pack.price / high, pack.price / low];
  });
  return [Math.floor(Math.min(...perGuest)), Math.ceil(Math.max(...perGuest))];
}
const [perGuestLow, perGuestHigh] = perGuestRange();
export const cateringPerGuest = { low: perGuestLow, high: perGuestHigh };
export const cateringMinimum = 400;
const shekels = (value: number) => value.toLocaleString('en-US');
const cheapestTray = Math.min(...cateringSections.flatMap((section) => section.items.flatMap((item) => (item.variants ?? [item]).map((variant) => variant.price))));

export const cateringOccasions = [
  'ברית ובריתה',
  'בר מצווה, בת מצווה וקידוש',
  'שבת חתן ושבע ברכות',
  'ימי הולדת ומסיבות כיתה',
  'ישיבות צוות ואירועי משרד',
  'שולחן חלבי לשבועות',
];

export const cateringFaq = [
  {
    question: 'כמה עולה קייטרינג חלבי לאדם?',
    answer: `בחבילות שלנו זה יוצא בערך ${perGuestLow} עד ${perGuestHigh} ₪ לאורח: ${cateringPackages.map((pack) => `חבילת ${pack.name} ב־${shekels(pack.price)} ₪ ל־${pack.guests}`).join(', ')}. אפשר גם להרכיב מגשים בודדים, מ־${cheapestTray} ₪ למגש.`,
  },
  {
    question: 'כמה מגשים צריך לאירוח?',
    answer: 'כלל אצבע: 8 עד 10 ביסים לאדם בסך הכול, ומגש פסטה או קערת סלט לכל 10 עד 12 סועדים. לאירוע של 20 איש מתאים בדרך כלל שני מגשי מאפים, מגש מיני פיצות, פסטה וסלט, ובדיוק לשם כך יש חבילת החגיגה.',
  },
  {
    question: 'כמה זמן מראש צריך להזמין?',
    answer: 'בדרך כלל 12 שעות מראש מספיקות. אנחנו מכינים הכול טרי לכל הזמנה ולא מחזיקים מלאי מוכן, אז שווה להתקשר ולתאם.',
  },
  {
    question: 'יש משלוח של מגשי אירוח בראשון לציון?',
    answer: 'כן. משלוח לכל ראשון לציון ב־25 ₪, או איסוף עצמי מהפיצרייה בז׳בוטינסקי 16, מול היכל התרבות.',
  },
  {
    question: 'האם הקייטרינג כשר?',
    answer: `כן. הכול חלבי ומוכן במטבח של פיצה וירטואוז, בהשגחת ${business.kosherSupervision}. חומרי הגלם בכשרות בד״ץ, אלא אם ביקשתם מוצר מסוים שאין לו כשרות כזו, ואז נעדכן אתכם מראש. ירקות העלים מגידול גוש ללא חרקים, וכל הירקות נשטפים ביסודיות.`,
  },
  {
    question: 'אפשר לשנות מילויים או להרכיב תפריט משלי?',
    answer: 'בטח. בוחרים מגשים, מילויים ורטבים כאן בעמוד, ושולחים לנו את ההזמנה בוואטסאפ. נחזור אליכם לאשר את הפרטים ואת שעת האיסוף או המשלוח.',
  },
];
