import type { LanguageCode } from '@vertex/shared';

/**
 * ★2026-12-01 ③ customer-facing form strings (5 languages). Field keys match
 * packages/shared/src/forms.ts (CUSTOMER_FORMS).
 */
export interface FormStrings {
  free: string;
  send: string;
  notNow: string;
  sending: string;
  required: string;
  nothingToChange: string;
  error: string;
  /** Shown after a form is sent. */
  sent: string;
  forms: Record<
    string,
    { title: string; intro: string; fields: Record<string, { label: string; placeholder: string }> }
  >;
}

const en: FormStrings = {
  free: 'Free of charge',
  send: 'Send form',
  notNow: 'Not now',
  sending: 'Sending…',
  required: 'Please fill in this item.',
  nothingToChange: 'Fill in at least one item you want to change.',
  error: 'Could not send. Please try again.',
  sent: 'Thank you. We received your form. Our staff will take care of it.',
  forms: {
    contact_update: {
      title: 'Personal information update',
      intro: 'Fill in only what you want to change. Leave the rest empty.',
      fields: {
        smartpit: { label: 'SmartPit number', placeholder: 'Enter your SmartPit number' },
        name: { label: 'Name / ownership name', placeholder: 'New name' },
        address: { label: 'Registered address', placeholder: 'New address' },
        phone: { label: 'Contact number', placeholder: 'New contact number' },
        email: { label: 'Email address', placeholder: 'New email address' },
        other: { label: 'Other contact information', placeholder: 'LINE ID, WhatsApp number or Messenger' },
      },
    },
    order_lookup: {
      title: 'Order and delivery check',
      intro: 'We will use these details to find your order.',
      fields: {
        registered_name: { label: 'Registered name', placeholder: 'Name used for the order' },
        plan: { label: 'Plan you ordered', placeholder: 'For example, the plan name' },
        note: { label: 'Anything else (optional)', placeholder: 'For example, the order date' },
      },
    },
  },
};

const id: FormStrings = {
  free: 'Gratis',
  send: 'Kirim formulir',
  notNow: 'Nanti saja',
  sending: 'Mengirim…',
  required: 'Mohon isi bagian ini.',
  nothingToChange: 'Isi minimal satu data yang ingin diubah.',
  error: 'Gagal mengirim. Silakan coba lagi.',
  sent: 'Terima kasih. Formulir Anda sudah kami terima. Staf kami akan menanganinya.',
  forms: {
    contact_update: {
      title: 'Perubahan data pribadi',
      intro: 'Isi hanya data yang ingin diubah. Biarkan yang lain kosong.',
      fields: {
        smartpit: { label: 'Nomor SmartPit', placeholder: 'Masukkan nomor SmartPit Anda' },
        name: { label: 'Nama / nama pemilik', placeholder: 'Nama baru' },
        address: { label: 'Alamat terdaftar', placeholder: 'Alamat baru' },
        phone: { label: 'Nomor kontak', placeholder: 'Nomor kontak baru' },
        email: { label: 'Alamat email', placeholder: 'Alamat email baru' },
        other: { label: 'Kontak lain', placeholder: 'ID LINE, nomor WhatsApp, atau Messenger' },
      },
    },
    order_lookup: {
      title: 'Cek pesanan dan pengiriman',
      intro: 'Kami akan memakai data ini untuk mencari pesanan Anda.',
      fields: {
        registered_name: { label: 'Nama terdaftar', placeholder: 'Nama yang dipakai saat memesan' },
        plan: { label: 'Paket yang dipesan', placeholder: 'Misalnya nama paket' },
        note: { label: 'Lainnya (opsional)', placeholder: 'Misalnya tanggal pemesanan' },
      },
    },
  },
};

const tl: FormStrings = {
  free: 'Libre',
  send: 'Ipadala ang form',
  notNow: 'Mamaya na',
  sending: 'Ipinapadala…',
  required: 'Pakisagutan ang bahaging ito.',
  nothingToChange: 'Maglagay ng kahit isang impormasyong gusto mong palitan.',
  error: 'Hindi naipadala. Pakisubukang muli.',
  sent: 'Salamat. Natanggap namin ang iyong form. Aasikasuhin ito ng aming staff.',
  forms: {
    contact_update: {
      title: 'Pagpapalit ng personal na impormasyon',
      intro: 'Punan lang ang gusto mong palitan. Iwanang blangko ang iba.',
      fields: {
        smartpit: { label: 'SmartPit number', placeholder: 'Ilagay ang iyong SmartPit number' },
        name: { label: 'Pangalan / pangalan ng may-ari', placeholder: 'Bagong pangalan' },
        address: { label: 'Nakarehistrong address', placeholder: 'Bagong address' },
        phone: { label: 'Contact number', placeholder: 'Bagong contact number' },
        email: { label: 'Email address', placeholder: 'Bagong email address' },
        other: { label: 'Iba pang contact', placeholder: 'LINE ID, WhatsApp number o Messenger' },
      },
    },
    order_lookup: {
      title: 'Pag-check ng order at delivery',
      intro: 'Gagamitin namin ito para hanapin ang iyong order.',
      fields: {
        registered_name: { label: 'Nakarehistrong pangalan', placeholder: 'Pangalang ginamit sa order' },
        plan: { label: 'Planong in-order', placeholder: 'Halimbawa, ang pangalan ng plan' },
        note: { label: 'Iba pa (opsyonal)', placeholder: 'Halimbawa, ang petsa ng order' },
      },
    },
  },
};

const ne: FormStrings = {
  free: 'निःशुल्क',
  send: 'फारम पठाउनुहोस्',
  notNow: 'अहिले होइन',
  sending: 'पठाउँदै…',
  required: 'कृपया यो भर्नुहोस्।',
  nothingToChange: 'परिवर्तन गर्न चाहेको कम्तीमा एउटा विवरण भर्नुहोस्।',
  error: 'पठाउन सकिएन। कृपया फेरि प्रयास गर्नुहोस्।',
  sent: 'धन्यवाद। हामीले तपाईंको फारम पायौं। हाम्रो स्टाफले यसको काम गर्नेछ।',
  forms: {
    contact_update: {
      title: 'व्यक्तिगत विवरण परिवर्तन',
      intro: 'परिवर्तन गर्न चाहेको मात्र भर्नुहोस्। बाँकी खाली छोड्नुहोस्।',
      fields: {
        smartpit: { label: 'SmartPit नम्बर', placeholder: 'आफ्नो SmartPit नम्बर लेख्नुहोस्' },
        name: { label: 'नाम / मालिकको नाम', placeholder: 'नयाँ नाम' },
        address: { label: 'दर्ता भएको ठेगाना', placeholder: 'नयाँ ठेगाना' },
        phone: { label: 'सम्पर्क नम्बर', placeholder: 'नयाँ सम्पर्क नम्बर' },
        email: { label: 'इमेल ठेगाना', placeholder: 'नयाँ इमेल ठेगाना' },
        other: { label: 'अन्य सम्पर्क', placeholder: 'LINE ID, WhatsApp नम्बर वा Messenger' },
      },
    },
    order_lookup: {
      title: 'अर्डर र डेलिभरी जाँच',
      intro: 'तपाईंको अर्डर खोज्न हामी यो विवरण प्रयोग गर्नेछौं।',
      fields: {
        registered_name: { label: 'दर्ता भएको नाम', placeholder: 'अर्डर गर्दा प्रयोग गरेको नाम' },
        plan: { label: 'अर्डर गरेको प्लान', placeholder: 'जस्तै: प्लानको नाम' },
        note: { label: 'अन्य (ऐच्छिक)', placeholder: 'जस्तै: अर्डर गरेको मिति' },
      },
    },
  },
};

const vi: FormStrings = {
  free: 'Miễn phí',
  send: 'Gửi biểu mẫu',
  notNow: 'Để sau',
  sending: 'Đang gửi…',
  required: 'Vui lòng điền mục này.',
  nothingToChange: 'Vui lòng điền ít nhất một thông tin muốn thay đổi.',
  error: 'Không gửi được. Vui lòng thử lại.',
  sent: 'Cảm ơn bạn. Chúng tôi đã nhận được biểu mẫu. Nhân viên của chúng tôi sẽ xử lý.',
  forms: {
    contact_update: {
      title: 'Cập nhật thông tin cá nhân',
      intro: 'Chỉ điền những mục bạn muốn thay đổi. Để trống các mục còn lại.',
      fields: {
        smartpit: { label: 'Số SmartPit', placeholder: 'Nhập số SmartPit của bạn' },
        name: { label: 'Họ tên / tên chủ sở hữu', placeholder: 'Tên mới' },
        address: { label: 'Địa chỉ đã đăng ký', placeholder: 'Địa chỉ mới' },
        phone: { label: 'Số điện thoại liên lạc', placeholder: 'Số điện thoại mới' },
        email: { label: 'Địa chỉ email', placeholder: 'Địa chỉ email mới' },
        other: { label: 'Thông tin liên lạc khác', placeholder: 'LINE ID, số WhatsApp hoặc Messenger' },
      },
    },
    order_lookup: {
      title: 'Kiểm tra đơn hàng và giao hàng',
      intro: 'Chúng tôi sẽ dùng thông tin này để tìm đơn hàng của bạn.',
      fields: {
        registered_name: { label: 'Tên đã đăng ký', placeholder: 'Tên dùng khi đặt hàng' },
        plan: { label: 'Gói đã đặt', placeholder: 'Ví dụ: tên gói' },
        note: { label: 'Khác (không bắt buộc)', placeholder: 'Ví dụ: ngày đặt hàng' },
      },
    },
  },
};

const ja: FormStrings = {
  free: '無料',
  send: 'フォームを送信',
  notNow: '今はしない',
  sending: '送信中…',
  required: 'この項目を入力してください。',
  nothingToChange: '変更したい項目を1つ以上入力してください。',
  error: '送信できませんでした。もう一度お試しください。',
  sent: 'ありがとうございます。フォームを受け付けました。スタッフが対応します。',
  forms: {
    contact_update: {
      title: '登録情報の変更',
      intro: '変更したい項目だけ入力してください。それ以外は空欄のままで大丈夫です。',
      fields: {
        smartpit: { label: 'SmartPit 番号', placeholder: 'SmartPit 番号を入力' },
        name: { label: '氏名・名義', placeholder: '新しい氏名' },
        address: { label: '登録住所', placeholder: '新しい住所' },
        phone: { label: '連絡先の電話番号', placeholder: '新しい電話番号' },
        email: { label: 'メールアドレス', placeholder: '新しいメールアドレス' },
        other: { label: 'その他の連絡先', placeholder: 'LINE ID、WhatsApp の番号、Messenger など' },
      },
    },
    order_lookup: {
      title: '注文・配送の確認',
      intro: 'ご注文を探すために、この情報を使います。',
      fields: {
        registered_name: { label: '登録している氏名', placeholder: '注文したときの氏名' },
        plan: { label: '注文したプラン', placeholder: '例：プラン名' },
        note: { label: 'その他（任意）', placeholder: '例：注文した日' },
      },
    },
  },
};

const ALL: Record<LanguageCode, FormStrings> = { en, id, tl, ne, vi, ja };

export function formStrings(lang: LanguageCode | string | null | undefined): FormStrings {
  return ALL[(lang ?? 'en') as LanguageCode] ?? en;
}
