import type { LanguageCode } from '@vertex/shared';

/**
 * ★2026-12-01 ③ customer-facing form strings. Field keys match
 * packages/shared/src/forms.ts (CUSTOMER_FORMS). ★2026-12-10: payment method +
 * number (also used by the handoff card), and the new-order form.
 */
export interface FormStrings {
  free: string;
  send: string;
  notNow: string;
  sending: string;
  required: string;
  nothingToChange: string;
  noContact: string;
  error: string;
  /** Shown after a form is sent. */
  sent: string;
  /** First entry of a choice list. */
  choose: string;
  paymentMethod: string;
  paymentMethods: Record<'smartpit' | 'gmo' | 'stripe' | 'unknown', string>;
  /** The number field's label for the chosen payment method. */
  paymentNumber: Record<'smartpit' | 'gmo' | 'stripe' | 'unknown', string>;
  forms: Record<
    string,
    {
      title: string;
      intro: string;
      fields: Record<string, { label: string; placeholder: string; options?: Record<string, string> }>;
    }
  >;
}

const en: FormStrings = {
  free: 'Free of charge',
  send: 'Send form',
  notNow: 'Not now',
  sending: 'Sending…',
  required: 'Please fill in this item.',
  nothingToChange: 'Fill in at least one item you want to change.',
  noContact: 'Enter an email address or a WhatsApp / LINE / Messenger contact.',
  error: 'Could not send. Please try again.',
  sent: 'Thank you. We received your form. Our staff will take care of it.',
  choose: 'Choose…',
  paymentMethod: 'How do you pay?',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: 'Not sure' },
  paymentNumber: {
    smartpit: 'SmartPit number',
    gmo: 'GMO number',
    stripe: 'Stripe number or registered email',
    unknown: 'Payment number (if you know it)',
  },
  forms: {
    contact_update: {
      title: 'Personal information update',
      intro: 'Fill in only what you want to change. Leave the rest empty.',
      fields: {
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
    new_order: {
      title: 'New order',
      intro: 'Leave your name and how we can reach you. Our staff will contact you to complete the order.',
      fields: {
        name: { label: 'Name', placeholder: 'Your full name' },
        email: { label: 'Email address', placeholder: 'name@example.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: 'Number or ID' },
        preferred: {
          label: 'How should we contact you?',
          placeholder: '',
          options: { email: 'Email', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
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
  noContact: 'Masukkan alamat email atau kontak WhatsApp / LINE / Messenger.',
  error: 'Gagal mengirim. Silakan coba lagi.',
  sent: 'Terima kasih. Formulir Anda sudah kami terima. Staf kami akan menanganinya.',
  choose: 'Pilih…',
  paymentMethod: 'Bagaimana Anda membayar?',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: 'Tidak yakin' },
  paymentNumber: {
    smartpit: 'Nomor SmartPit',
    gmo: 'Nomor GMO',
    stripe: 'Nomor Stripe atau email terdaftar',
    unknown: 'Nomor pembayaran (jika tahu)',
  },
  forms: {
    contact_update: {
      title: 'Perubahan data pribadi',
      intro: 'Isi hanya data yang ingin diubah. Biarkan yang lain kosong.',
      fields: {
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
    new_order: {
      title: 'Pesanan baru',
      intro: 'Tuliskan nama dan cara menghubungi Anda. Staf kami akan menghubungi Anda untuk menyelesaikan pesanan.',
      fields: {
        name: { label: 'Nama', placeholder: 'Nama lengkap Anda' },
        email: { label: 'Alamat email', placeholder: 'nama@contoh.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: 'Nomor atau ID' },
        preferred: {
          label: 'Bagaimana kami sebaiknya menghubungi Anda?',
          placeholder: '',
          options: { email: 'Email', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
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
  noContact: 'Maglagay ng email address o ng contact sa WhatsApp / LINE / Messenger.',
  error: 'Hindi naipadala. Pakisubukang muli.',
  sent: 'Salamat. Natanggap namin ang iyong form. Aasikasuhin ito ng aming staff.',
  choose: 'Pumili…',
  paymentMethod: 'Paano ka nagbabayad?',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: 'Hindi sigurado' },
  paymentNumber: {
    smartpit: 'SmartPit number',
    gmo: 'GMO number',
    stripe: 'Stripe number o nakarehistrong email',
    unknown: 'Payment number (kung alam mo)',
  },
  forms: {
    contact_update: {
      title: 'Pagpapalit ng personal na impormasyon',
      intro: 'Punan lang ang gusto mong palitan. Iwanang blangko ang iba.',
      fields: {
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
    new_order: {
      title: 'Bagong order',
      intro: 'Ilagay ang iyong pangalan at kung paano ka namin makokontak. Kokontakin ka ng aming staff para tapusin ang order.',
      fields: {
        name: { label: 'Pangalan', placeholder: 'Buong pangalan' },
        email: { label: 'Email address', placeholder: 'pangalan@halimbawa.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: 'Number o ID' },
        preferred: {
          label: 'Paano ka namin kokontakin?',
          placeholder: '',
          options: { email: 'Email', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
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
  noContact: 'इमेल ठेगाना वा WhatsApp / LINE / Messenger सम्पर्क लेख्नुहोस्।',
  error: 'पठाउन सकिएन। कृपया फेरि प्रयास गर्नुहोस्।',
  sent: 'धन्यवाद। हामीले तपाईंको फारम पायौं। हाम्रो स्टाफले यसको काम गर्नेछ।',
  choose: 'छान्नुहोस्…',
  paymentMethod: 'तपाईं कसरी भुक्तानी गर्नुहुन्छ?',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: 'थाहा छैन' },
  paymentNumber: {
    smartpit: 'SmartPit नम्बर',
    gmo: 'GMO नम्बर',
    stripe: 'Stripe नम्बर वा दर्ता भएको इमेल',
    unknown: 'भुक्तानी नम्बर (थाहा भए)',
  },
  forms: {
    contact_update: {
      title: 'व्यक्तिगत विवरण परिवर्तन',
      intro: 'परिवर्तन गर्न चाहेको मात्र भर्नुहोस्। बाँकी खाली छोड्नुहोस्।',
      fields: {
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
    new_order: {
      title: 'नयाँ अर्डर',
      intro: 'आफ्नो नाम र हामीले कसरी सम्पर्क गर्ने लेख्नुहोस्। अर्डर पूरा गर्न हाम्रो स्टाफले तपाईंलाई सम्पर्क गर्नेछ।',
      fields: {
        name: { label: 'नाम', placeholder: 'पूरा नाम' },
        email: { label: 'इमेल ठेगाना', placeholder: 'name@example.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: 'नम्बर वा ID' },
        preferred: {
          label: 'हामीले कसरी सम्पर्क गरौं?',
          placeholder: '',
          options: { email: 'इमेल', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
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
  noContact: 'Vui lòng nhập email hoặc liên hệ WhatsApp / LINE / Messenger.',
  error: 'Không gửi được. Vui lòng thử lại.',
  sent: 'Cảm ơn bạn. Chúng tôi đã nhận được biểu mẫu. Nhân viên của chúng tôi sẽ xử lý.',
  choose: 'Chọn…',
  paymentMethod: 'Bạn thanh toán bằng cách nào?',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: 'Không chắc' },
  paymentNumber: {
    smartpit: 'Số SmartPit',
    gmo: 'Số GMO',
    stripe: 'Số Stripe hoặc email đã đăng ký',
    unknown: 'Số thanh toán (nếu biết)',
  },
  forms: {
    contact_update: {
      title: 'Cập nhật thông tin cá nhân',
      intro: 'Chỉ điền những mục bạn muốn thay đổi. Để trống các mục còn lại.',
      fields: {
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
    new_order: {
      title: 'Đơn hàng mới',
      intro: 'Vui lòng để lại tên và cách liên lạc. Nhân viên sẽ liên hệ với bạn để hoàn tất đơn hàng.',
      fields: {
        name: { label: 'Họ tên', placeholder: 'Họ tên đầy đủ' },
        email: { label: 'Địa chỉ email', placeholder: 'ten@vidu.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: 'Số hoặc ID' },
        preferred: {
          label: 'Chúng tôi nên liên hệ bạn qua đâu?',
          placeholder: '',
          options: { email: 'Email', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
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
  noContact: 'メールアドレスか、WhatsApp / LINE / Messenger の連絡先を入力してください。',
  error: '送信できませんでした。もう一度お試しください。',
  sent: 'ありがとうございます。フォームを受け付けました。スタッフが対応します。',
  choose: '選んでください…',
  paymentMethod: 'お支払い方法',
  paymentMethods: { smartpit: 'SmartPit', gmo: 'GMO', stripe: 'Stripe', unknown: '分からない' },
  paymentNumber: {
    smartpit: 'SmartPit 番号',
    gmo: 'GMO 番号',
    stripe: 'Stripe の番号または登録メールアドレス',
    unknown: 'お支払い番号（分かれば）',
  },
  forms: {
    contact_update: {
      title: '登録情報の変更',
      intro: '変更したい項目だけ入力してください。それ以外は空欄のままで大丈夫です。',
      fields: {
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
    new_order: {
      title: '新規のお申し込み',
      intro: 'お名前とご連絡先をご入力ください。お申し込みの手続きのため、スタッフからご連絡します。',
      fields: {
        name: { label: 'お名前', placeholder: 'フルネーム' },
        email: { label: 'メールアドレス', placeholder: 'name@example.com' },
        messaging: { label: 'WhatsApp / LINE / Messenger', placeholder: '番号または ID' },
        preferred: {
          label: 'ご希望の連絡方法',
          placeholder: '',
          options: { email: 'メール', whatsapp: 'WhatsApp', line: 'LINE', messenger: 'Messenger' },
        },
      },
    },
  },
};

const ALL: Record<LanguageCode, FormStrings> = { en, id, tl, ne, vi, ja };

export function formStrings(lang: LanguageCode | string | null | undefined): FormStrings {
  return ALL[(lang ?? 'en') as LanguageCode] ?? en;
}

type PayKey = keyof FormStrings['paymentMethods'];

/** Label + placeholder of a form field in the customer's language (payment fields included). */
export function fieldText(
  s: FormStrings,
  formId: string,
  key: string,
  values: Record<string, string>,
): { label: string; placeholder: string; options?: Record<string, string> } | null {
  if (key === 'payment_method') return { label: s.paymentMethod, placeholder: '', options: s.paymentMethods };
  if (key === 'payment_number') {
    const m = (values.payment_method || 'unknown') as PayKey;
    return { label: s.paymentNumber[m] ?? s.paymentNumber.unknown, placeholder: '' };
  }
  return s.forms[formId]?.fields[key] ?? null;
}
