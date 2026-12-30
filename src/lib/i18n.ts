import { LanguageCode } from '../types';

export interface Translations {
  dir: 'ltr' | 'rtl';
  brand: {
    tagline: string;
    since: string;
  };
  nav: {
    myCard: string;
    appointments: string;
    history: string;
    profile: string;
    barberAdmin: string;
    register: string;
    demoMode: string;
    liveMode: string;
  };
  card: {
    loyaltyTitle: string;
    customerId: string;
    paidHaircuts: string;
    currentStamps: string;
    remainingForFree: string;
    freeHaircutReady: string;
    notYetEarned: string;
    rewardRedeemed: string;
    lastHaircut: string;
    noHaircutsYet: string;
    nextAppointment: string;
    noUpcomingAppointment: string;
    bookAppointment: string;
    copyCardLink: string;
    linkCopied: string;
    showQrToBarber: string;
    notificationsTitle: string;
    noNotifications: string;
    inactivityReminder: string;
    markAllRead: string;
  };
  booking: {
    title: string;
    subtitle: string;
    selectDate: string;
    selectService: string;
    selectTime: string;
    submitRequest: string;
    submitting: string;
    noSlotsDay: string;
    closedDay: string;
    pendingNotice: string;
    yourAppointments: string;
    noAppointments: string;
    slotReservedSuccess: string;
  };
  status: {
    pending: string;
    confirmed: string;
    cancelled: string;
    rejected: string;
    completed: string;
    available: string;
    blocked: string;
  };
  history: {
    title: string;
    paidHaircut: string;
    freeHaircut: string;
    stampAdded: string;
    rewardUsed: string;
    voided: string;
    noHistory: string;
    rewardsHistory: string;
    earnedOn: string;
    redeemedOn: string;
  };
  profile: {
    title: string;
    fullName: string;
    phoneNumber: string;
    personalUrl: string;
    requestCorrection: string;
    correctionSent: string;
    correctionDesc: string;
    submitCorrection: string;
    shopMenu: string;
    contactShop: string;
  };
  register: {
    title: string;
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    createButton: string;
    creating: string;
    instantNote: string;
  };
  admin: {
    dashboardTitle: string;
    overview: string;
    customers: string;
    rewards: string;
    appointments: string;
    weeklySchedule: string;
    availability: string;
    inactive: string;
    auditLog: string;
    signInGoogle: string;
    signOut: string;
    scanQr: string;
    shopQr: string;
    confirmPaidHaircut: string;
    redeemFreeHaircut: string;
    batchConfirm: string;
    manualBooking: string;
    blockSlot: string;
    callCustomer: string;
    confirmAppt: string;
    rejectAppt: string;
    cancelAppt: string;
    completeAppt: string;
    resetDemo: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    dir: 'ltr',
    brand: {
      tagline: 'Digital Loyalty Card & Appointments',
      since: 'SINCE 1983',
    },
    nav: {
      myCard: 'My Card',
      appointments: 'Appointments',
      history: 'Haircut History',
      profile: 'My Profile',
      barberAdmin: 'Barber Dashboard',
      register: 'Get My Card',
      demoMode: 'Demo Mode',
      liveMode: 'Live Shop',
    },
    card: {
      loyaltyTitle: '5-Stamp Loyalty Card',
      customerId: 'Member ID',
      paidHaircuts: 'Paid Haircuts',
      currentStamps: 'Current Stamps',
      remainingForFree: 'more paid haircuts for a free haircut',
      freeHaircutReady: 'Free Haircut Available',
      notYetEarned: 'Not yet earned',
      rewardRedeemed: 'Free haircut redeemed',
      lastHaircut: 'Last Haircut',
      noHaircutsYet: 'No visits yet',
      nextAppointment: 'Next Appointment',
      noUpcomingAppointment: 'None scheduled',
      bookAppointment: 'Book Appointment',
      copyCardLink: 'Copy Card Link',
      linkCopied: 'Card link copied',
      showQrToBarber: 'Show this QR code to your barber at checkout',
      notificationsTitle: 'Card Updates & Reminders',
      noNotifications: 'No updates yet. Your stamps and bookings will appear here.',
      inactivityReminder: 'It has been over 15 days since your last haircut — ready for a fresh cut?',
      markAllRead: 'Mark all read',
    },
    booking: {
      title: 'Book an Appointment',
      subtitle: 'Pick an available date and time. Your barber will call you to confirm.',
      selectDate: '1. Select Date',
      selectService: '2. Service (Optional)',
      selectTime: '3. Select Available Time',
      submitRequest: 'Request Appointment',
      submitting: 'Reserving slot...',
      noSlotsDay: 'No available time slots remaining on this date.',
      closedDay: 'Shop is closed on this day.',
      pendingNotice: 'Booking temporarily reserves the slot and requires phone confirmation from Dish Barbershop.',
      yourAppointments: 'Your Appointments',
      noAppointments: 'You have not booked any appointments yet.',
      slotReservedSuccess: 'Request sent! Your slot is temporarily reserved while the barber confirms by phone.',
    },
    status: {
      pending: 'Pending Confirmation',
      confirmed: 'Confirmed',
      cancelled: 'Cancelled',
      rejected: 'Rejected',
      completed: 'Completed',
      available: 'Available',
      blocked: 'Blocked',
    },
    history: {
      title: 'Haircut & Reward History',
      paidHaircut: 'Paid Haircut',
      freeHaircut: 'Free Reward Haircut',
      stampAdded: '+1 Stamp',
      rewardUsed: 'Reward Redeemed (0 stamps)',
      voided: 'Corrected / Voided',
      noHistory: 'Your haircut visits will appear here once confirmed by your barber.',
      rewardsHistory: 'Free Haircut Rewards',
      earnedOn: 'Earned',
      redeemedOn: 'Redeemed',
    },
    profile: {
      title: 'My Profile & Shop Menu',
      fullName: 'Full Name',
      phoneNumber: 'Phone Number',
      personalUrl: 'Personal Card Link',
      requestCorrection: 'Request Information Correction',
      correctionSent: 'Correction request sent to the barber.',
      correctionDesc: 'Need to update your name or phone number? Send a quick request to Dish Barbershop.',
      submitCorrection: 'Send Correction Request',
      shopMenu: 'Dish Barbershop Menu (TND)',
      contactShop: 'Contact Dish Barbershop',
    },
    register: {
      title: 'Create Your Digital Barber Card',
      subtitle: 'Collect 5 paid haircuts and unlock your 6th haircut free. No app download required.',
      nameLabel: 'Full Name',
      namePlaceholder: 'e.g. Youssef Ben Ali',
      phoneLabel: 'Phone Number',
      phonePlaceholder: 'e.g. +216 50 123 456',
      createButton: 'Generate My Personal Card',
      creating: 'Creating your card...',
      instantNote: 'Bookmark your personal card URL after registration to track stamps and book appointments anytime.',
    },
    admin: {
      dashboardTitle: 'Barber Admin Dashboard',
      overview: 'Overview',
      customers: 'Customers & Stamps',
      rewards: 'Rewards',
      appointments: 'Appointments',
      weeklySchedule: 'Weekly Schedule',
      availability: 'Availability & Settings',
      inactive: 'Inactive (15+ Days)',
      auditLog: 'Audit Log',
      signInGoogle: 'Sign in with Google',
      signOut: 'Sign Out',
      scanQr: 'Scan Customer QR',
      shopQr: 'Shop Registration QR',
      confirmPaidHaircut: 'Confirm Paid Cut (+1)',
      redeemFreeHaircut: 'Redeem Free Cut',
      batchConfirm: 'Batch Confirm Selected',
      manualBooking: 'Manual Booking',
      blockSlot: 'Block Slot',
      callCustomer: 'Call',
      confirmAppt: 'Confirm',
      rejectAppt: 'Reject',
      cancelAppt: 'Cancel',
      completeAppt: 'Complete',
      resetDemo: 'Reset Demo Data',
    },
  },
  fr: {
    dir: 'ltr',
    brand: {
      tagline: 'Carte de Fidélité Digitale & Rendez-vous',
      since: 'DEPUIS 1983',
    },
    nav: {
      myCard: 'Ma Carte',
      appointments: 'Rendez-vous',
      history: 'Historique',
      profile: 'Mon Profil',
      barberAdmin: 'Espace Barbier',
      register: 'Créer Ma Carte',
      demoMode: 'Mode Démo',
      liveMode: 'Boutique Réelle',
    },
    card: {
      loyaltyTitle: 'Carte Fidélité 5 Tampons',
      customerId: 'ID Client',
      paidHaircuts: 'Coupes Payées',
      currentStamps: 'Tampons Actuels',
      remainingForFree: 'coupes payées restantes pour une coupe gratuite',
      freeHaircutReady: 'Coupe Gratuite Disponible',
      notYetEarned: 'Pas encore obtenue',
      rewardRedeemed: 'Coupe gratuite utilisée',
      lastHaircut: 'Dernière Coupe',
      noHaircutsYet: 'Aucune visite',
      nextAppointment: 'Prochain RDV',
      noUpcomingAppointment: 'Aucun prévu',
      bookAppointment: 'Prendre Rendez-vous',
      copyCardLink: 'Copier le Lien',
      linkCopied: 'Lien copié',
      showQrToBarber: 'Présentez ce QR code au barbier après votre coupe',
      notificationsTitle: 'Mises à jour & Rappels',
      noNotifications: 'Aucune notification pour le moment.',
      inactivityReminder: 'Plus de 15 jours depuis votre dernière coupe — prêt pour un passage chez Dish ?',
      markAllRead: 'Tout marquer lu',
    },
    booking: {
      title: 'Prendre un Rendez-vous',
      subtitle: 'Choisissez une date et un créneau libre. Le barbier vous appellera pour confirmer.',
      selectDate: '1. Choisir une Date',
      selectService: '2. Prestation (Optionnel)',
      selectTime: '3. Choisir un Créneau',
      submitRequest: 'Envoyer la Demande',
      submitting: 'Réservation...',
      noSlotsDay: 'Aucun créneau disponible pour cette date.',
      closedDay: 'Le salon est fermé ce jour.',
      pendingNotice: 'Le créneau est réservé temporairement jusqu’à confirmation téléphonique par Dish Barbershop.',
      yourAppointments: 'Vos Rendez-vous',
      noAppointments: 'Aucun rendez-vous enregistré.',
      slotReservedSuccess: 'Demande envoyée ! Votre créneau est réservé en attente d’appel de confirmation.',
    },
    status: {
      pending: 'En attente',
      confirmed: 'Confirmé',
      cancelled: 'Annulé',
      rejected: 'Refusé',
      completed: 'Terminé',
      available: 'Disponible',
      blocked: 'Bloqué',
    },
    history: {
      title: 'Historique des Coupes & Récompenses',
      paidHaircut: 'Coupe Payée',
      freeHaircut: 'Coupe Gratuite (Fidélité)',
      stampAdded: '+1 Tampon',
      rewardUsed: 'Récompense Utilisée (0 tampon)',
      voided: 'Corrigé / Annulé',
      noHistory: 'Vos visites apparaîtront ici dès confirmation par le barbier.',
      rewardsHistory: 'Récompenses Coupe Gratuite',
      earnedOn: 'Obtenue le',
      redeemedOn: 'Utilisée le',
    },
    profile: {
      title: 'Mon Profil & Tarifs',
      fullName: 'Nom Complet',
      phoneNumber: 'Téléphone',
      personalUrl: 'Lien de Ma Carte',
      requestCorrection: 'Demander une Correction',
      correctionSent: 'Demande envoyée au barbier.',
      correctionDesc: 'Besoin de modifier votre nom ou numéro ? Envoyez une demande à Dish Barbershop.',
      submitCorrection: 'Envoyer la Demande',
      shopMenu: 'Tarifs Dish Barbershop (DT)',
      contactShop: 'Contacter Dish Barbershop',
    },
    register: {
      title: 'Créez Votre Carte Barbier',
      subtitle: 'Cumulez 5 coupes payées et profitez de la 6ème gratuite. Sans application à installer.',
      nameLabel: 'Nom Complet',
      namePlaceholder: 'ex. Youssef Ben Ali',
      phoneLabel: 'Numéro de Téléphone',
      phonePlaceholder: 'ex. +216 50 123 456',
      createButton: 'Générer Ma Carte Digitale',
      creating: 'Création en cours...',
      instantNote: 'Enregistrez le lien de votre carte personnelle pour suivre vos tampons et réserver.',
    },
    admin: {
      dashboardTitle: 'Tableau de Bord Barbier',
      overview: 'Vue d’ensemble',
      customers: 'Clients & Tampons',
      rewards: 'Récompenses',
      appointments: 'Rendez-vous',
      weeklySchedule: 'Planning Hebdo',
      availability: 'Horaires & Paramètres',
      inactive: 'Inactifs (15+ j)',
      auditLog: 'Journal d’Audit',
      signInGoogle: 'Connexion Google',
      signOut: 'Déconnexion',
      scanQr: 'Scanner QR Client',
      shopQr: 'QR Inscription Salon',
      confirmPaidHaircut: 'Valider Coupe (+1)',
      redeemFreeHaircut: 'Utiliser Gratuite',
      batchConfirm: 'Valider Sélection',
      manualBooking: 'RDV Manuel',
      blockSlot: 'Bloquer Créneau',
      callCustomer: 'Appeler',
      confirmAppt: 'Confirmer',
      rejectAppt: 'Refuser',
      cancelAppt: 'Annuler',
      completeAppt: 'Terminer',
      resetDemo: 'Réinitialiser Démo',
    },
  },
  ar: {
    dir: 'rtl',
    brand: {
      tagline: 'بطاقة الوفاء الرقمية وحجز المواعيد',
      since: 'منذ 1983',
    },
    nav: {
      myCard: 'بطاقتي',
      appointments: 'المواعيد',
      history: 'السجل',
      profile: 'ملفي',
      barberAdmin: 'لوحة الحلاق',
      register: 'احصل على بطاقتك',
      demoMode: 'الوضع التجريبي',
      liveMode: 'النظام الحقيقي',
    },
    card: {
      loyaltyTitle: 'بطاقة الوفاء (5 أختام)',
      customerId: 'رقم الحريف',
      paidHaircuts: 'الحلاقات المدفوعة',
      currentStamps: 'الأختام الحالية',
      remainingForFree: 'حلاقات مدفوعة متبقية للحصول على حلاقة مجانية',
      freeHaircutReady: 'حلاقة مجانية متاحة الآن',
      notYetEarned: 'لم تكتمل بعد',
      rewardRedeemed: 'تم استخدام المكافأة',
      lastHaircut: 'آخر حلاقة',
      noHaircutsYet: 'لا توجد زيارات بعد',
      nextAppointment: 'الموعد القادم',
      noUpcomingAppointment: 'لا يوجد موعد محجوز',
      bookAppointment: 'احجز موعداً',
      copyCardLink: 'نسخ رابط البطاقة',
      linkCopied: 'تم نسخ الرابط',
      showQrToBarber: 'أظهر رمز QR هذا للحلاق عند الدفع',
      notificationsTitle: 'الإشعارات والتذكيرات',
      noNotifications: 'لا توجد إشعارات بعد.',
      inactivityReminder: 'مرّ أكثر من 15 يوماً على آخر حلاقة — هل حان وقت قصة جديدة؟',
      markAllRead: 'تحديد الكل كمقروء',
    },
    booking: {
      title: 'حجز موعد',
      subtitle: 'اختر التاريخ والوقت المناسب. سيتصل بك الحلاق لتأكيد الموعد.',
      selectDate: '1. اختر التاريخ',
      selectService: '2. الخدمة (اختياري)',
      selectTime: '3. اختر الوقت المتاح',
      submitRequest: 'إرسال طلب الموعد',
      submitting: 'جاري الحجز المؤقت...',
      noSlotsDay: 'لا توجد أوقات متاحة في هذا اليوم.',
      closedDay: 'المحل مغلق في هذا اليوم.',
      pendingNotice: 'الحجز يحجز الموعد مؤقتاً ويحتاج لتأكيد هاتفي من Dish Barbershop.',
      yourAppointments: 'مواعيدك',
      noAppointments: 'لم تقم بحجز أي موعد بعد.',
      slotReservedSuccess: 'تم إرسال الطلب! الموعد محجوز مؤقتاً بانتظار تأكيد الحلاق.',
    },
    status: {
      pending: 'بانتظار التأكيد',
      confirmed: 'مؤكد',
      cancelled: 'ملغى',
      rejected: 'مرفوض',
      completed: 'مكتمل',
      available: 'متاح',
      blocked: 'مغلق',
    },
    history: {
      title: 'سجل الحلاقات والمكافآت',
      paidHaircut: 'حلاقة مدفوعة',
      freeHaircut: 'حلاقة مجانية (مكافأة)',
      stampAdded: '+1 ختم',
      rewardUsed: 'استخدام مكافأة (0 ختم)',
      voided: 'مصحح / ملغى',
      noHistory: 'ستظهر زياراتك هنا بمجرد تأكيدها من طرف الحلاق.',
      rewardsHistory: 'سجل الحلاقات المجانية',
      earnedOn: 'مكتسبة بتاريخ',
      redeemedOn: 'مستخدمة بتاريخ',
    },
    profile: {
      title: 'ملفي الشخصي والتعريفة',
      fullName: 'الاسم الكامل',
      phoneNumber: 'رقم الهاتف',
      personalUrl: 'رابط بطاقتي الشخصية',
      requestCorrection: 'طلب تصحيح البيانات',
      correctionSent: 'تم إرسال طلب التصحيح للحلاق.',
      correctionDesc: 'هل تحتاج لتعديل اسمك أو رقم هاتفك؟ أرسل طلباً سريعاً لإدارة المحل.',
      submitCorrection: 'إرسال الطلب',
      shopMenu: 'التعريفة — Dish Barbershop (DT)',
      contactShop: 'تواصل مع المحل',
    },
    register: {
      title: 'أنشئ بطاقة الحلاق الرقمية',
      subtitle: 'اجمع 5 حلاقات مدفوعة واحصل على السادسة مجاناً دون تثبيت أي تطبيق.',
      nameLabel: 'الاسم الكامل',
      namePlaceholder: 'مثال: يوسف بن علي',
      phoneLabel: 'رقم الهاتف',
      phonePlaceholder: 'مثال: +216 50 123 456',
      createButton: 'إنشاء بطاقتي الرقمية',
      creating: 'جاري إنشاء البطاقة...',
      instantNote: 'احتفظ برابط بطاقتك الشخصية لمتابعة أختامك وحجز مواعيدك في أي وقت.',
    },
    admin: {
      dashboardTitle: 'لوحة تحكم الحلاق',
      overview: 'نظرة عامة',
      customers: 'الحرفاء والأختام',
      rewards: 'المكافآت',
      appointments: 'المواعيد',
      weeklySchedule: 'الجدول الأسبوعي',
      availability: 'أوقات العمل والإعدادات',
      inactive: 'غير نشطين (+15 يوم)',
      auditLog: 'سجل العمليات',
      signInGoogle: 'تسجيل الدخول بـ Google',
      signOut: 'تسجيل الخروج',
      scanQr: 'مسح QR الحريف',
      shopQr: 'QR تسجيل المحل',
      confirmPaidHaircut: 'تأكيد حلاقة (+1)',
      redeemFreeHaircut: 'تفعيل حلاقة مجانية',
      batchConfirm: 'تأكيد المحددين',
      manualBooking: 'حجز يدوي',
      blockSlot: 'حظر وقت',
      callCustomer: 'اتصال',
      confirmAppt: 'تأكيد',
      rejectAppt: 'رفض',
      cancelAppt: 'إلغاء',
      completeAppt: 'إنهاء',
      resetDemo: 'إعادة ضبط التجريبي',
    },
  },
};
