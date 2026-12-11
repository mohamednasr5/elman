/**
 * المنزلة وناسها — Admin Control Panel (Instant SPA + Sponsored Ads Edition)
 * Zero-latency navigation, in-memory caching, responsive mobile bottom-bar,
 * and complete Sponsored Place / Paid Ad priority controls.
 */

import { getDB, dbGet, dbSet, dbUpdate, dbRemove, dbPush, dbIncrement, serverTimestamp, getSettings, updateSettings, getCategories, saveCategoryTurso, deleteCategoryTurso, getPublishedPlaces, getAdminPlacesTurso, getAllReviews, adminAddReview, adminUpdateReview, adminDeleteReview, adminBulkDeleteReviews, parseBulkReviews, adminBulkAddReviews, generateSyntheticReviews, isPlaceBanned, adminBanPlace, adminUnbanPlace, getAllProducts, adminApproveProduct, adminRejectProduct, adminDeleteProduct, adminApproveReportedReview, HAMMAD_TESTIMONIALS, HAMMAD_PLACE_SLUG, broadcastNewPlaceNotification, broadcastPlaceVerifiedNotification, adminBanIp, adminUnbanIp, getAllBannedIps, syncPlaceToWorkerTurso, invalidateLocalPlaceCache, getAllUsersTurso, getCategoryRequestsTurso, updateCategoryRequestTurso, getVerificationRequestsTurso, updateVerificationRequestTurso, updateUserTurso, getPlaceAnalyticsReport, getAdminPhoneReports, actOnPhoneReport } from '../../core/db.js?v=b181a3ca';
import { WORKER_URL } from '../../core/firebase.js';
import { api } from '../../core/api.js';
import { isAdmin, getCurrentUser, getIdToken } from '../../core/auth.js';
import { setStoredCoinsBalance } from '../../core/coins-sync.js';
import { uploadImage } from '../../services/upload.service.js';
import { renderStatusBadge } from '../components/VerifiedBadge.js';
import { showModal, showConfirm } from '../components/Modal.js';
import { toast } from '../components/Toast.js';
import { formatDate, formatPublishTime, formatFullDateTime } from '../../utils/date.js';
import { 
  fetchServiceRequests, 
  updateServiceRequest, 
  deleteServiceRequest, 
  closeServiceRequest, 
  fetchLiveCraftsmen, 
  toggleCraftsmanLive, 
  updateCraftsmanLive, 
  deleteCraftsmanLive 
} from '../../services/interactive-hub.service.js';
import { openCraftsmanLiveToggleModal } from '../components/WhoIsAvailableNow.js';
import { openNeedServiceModal } from '../components/NeedServiceModal.js';
import { getPendingLiveNews, getPublishedLiveNews, adminApproveLiveNews, adminUpdateLiveNews, adminDeleteLiveNews, submitLiveReport, NEWS_CATEGORIES, STATUS_TAGS } from '../../services/live-news.service.js';
import { getLoyaltyLevelInfo, LOYALTY_LEVELS } from '../../services/loyalty.service.js';
import { arabicMatch, normalizeArabic } from '../../utils/arabic.js';
import { normalizePhoneNumber } from '../../utils/phone.js';
import { isAtmPlace, ATM_UNIFIED_COVER, ATM_UNIFIED_LOGO } from '../../utils/atm.js';
import { extractCoordinates, MANZALA_VILLAGES_LIST } from '../../utils/maps.js';
import { ALL_PROFESSIONS } from '../../utils/professions-data.js';
import { normalizeSocialLink, attachSmartSocialInput } from '../../utils/social.js';
import { renderPaymentSelectForm, getSelectedPaymentMethods, initPaymentFormEvents } from '../../utils/payments.js';

// ── In-Memory Cache Store for 0ms Tab Switching ──
const adminCache = {
  users: null,
  places: null,
  products: null,
  offers: null,
  ads: null,
  verificationRequests: null,
  phoneReports: null,
  categoryRequests: null,
  categories: null,
  settings: null,
  reviews: null,
  isPreloaded: false
};

let _currentUser = null;
let _currentSection = 'overview';

// ── SVG Icon Helper ──
function svgIcon(path) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">${path}</svg>`;
}

const ICONS = {
  chart:     svgIcon('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'),
  pin:       svgIcon('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>'),
  shield:    svgIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>'),
  phone:     svgIcon('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  folder:    svgIcon('<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>'),
  users:     svgIcon('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  tag:       svgIcon('<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>'),
  megaphone: svgIcon('<path d="m3 11 19-9-9 19-2-8-8-2z"/>'),
  cog:       svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  home:      svgIcon('<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>'),
  globe:     svgIcon('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
  trash:     svgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  edit:      svgIcon('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>'),
  eye:       svgIcon('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'),
  check:     svgIcon('<polyline points="20 6 9 17 4 12"/>'),
  x:         svgIcon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
  plus:      svgIcon('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
  star:      svgIcon('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>'),
  clock:     svgIcon('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'),
  bullhorn:  svgIcon('<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>'),
  briefcase: svgIcon('<rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'),
  coins:     svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2.5-2.5 3.5"/>')
};

function navLink(sectionKey, href, icon, label, active) {
  return `<a href="${href}" data-section="${sectionKey}" class="dashboard-nav-item${active ? ' active' : ''}" style="position:relative;display:flex;align-items:center;justify-content:space-between">
    <div style="display:inline-flex;align-items:center;gap:10px">
      <span style="display:inline-flex;align-items:center">${icon}</span>
      <span>${label}</span>
    </div>
    <span class="admin-nav-badge" data-badge-sec="${sectionKey}" style="display:none"></span>
  </a>`;
}

function resolvePublicPlaceUrl(slug) {
  return `/place.html?slug=${slug}`;
}

export function getPlaceUrl(slugOrId) {
  if (!slugOrId) return '#';
  if (typeof slugOrId === 'string' && (slugOrId.startsWith('http://') || slugOrId.startsWith('https://'))) {
    return slugOrId;
  }
  return resolvePublicPlaceUrl(encodeURIComponent(slugOrId));
}


// ─────────────────────────────────────────────
//  MAIN ENTRY POINT
// ─────────────────────────────────────────────
export async function renderAdmin($container, { user, section = 'overview' }) {
  if (!user || !isAdmin(user)) return;
  _currentUser = user;
  _currentSection = section;
  // Explicitly remove public bottom nav in admin
  document.getElementById('nav-slot')?.remove();
  document.querySelector('.bottom-nav')?.remove();
  document.body.classList.add('admin-page');

  $container.innerHTML = `
    <div class="dashboard-layout">
      <!-- Admin Sidebar -->
      <aside class="dashboard-sidebar" style="background:#0F273D;color:#fff" role="navigation" aria-label="لوحة الإدارة">
        <div class="dashboard-sidebar__user" style="border-color:rgba(255,255,255,0.1)">
          <img src="${user.photoURL || './icons/icon-72x72.png'}" class="dashboard-sidebar__avatar" alt="${escHtml(user.name)}" />
          <div>
            <div class="dashboard-sidebar__name" style="color:#fff">${escHtml(user.name)}</div>
            <div class="dashboard-sidebar__role" style="color:var(--secondary,#F5A623)">إدارة المنصة ★</div>
          </div>
        </div>

        <nav class="dashboard-sidebar__nav" id="admin-sidebar-nav">
          ${navLink('overview',      '#', ICONS.chart,     'الإحصائيات',     section === 'overview')}
          ${navLink('places',        '#', ICONS.pin,       'الأماكن',         section === 'places')}
          ${navLink('integrity',     '#', ICONS.shield,    'سلامة قاعدة البيانات', section === 'integrity')}
          ${navLink('services-hub',  '#', ICONS.bullhorn,  'طلبات الخدمات والمتاحين ⚡', ['services-hub', 'live-news'].includes(section))}
          ${navLink('job-seekers',   '#', ICONS.briefcase, 'الباحثون عن عمل 💼', section === 'job-seekers')}
          ${navLink('jobs',          '#', ICONS.bullhorn,  'الوظائف الشاغرة 📢', section === 'jobs')}
          ${navLink('products',      '#', ICONS.tag,       'المنتجات والمراجعة 🛍️', section === 'products')}
          ${navLink('reviews',       '#', ICONS.star,      'التقييمات ⭐',    section === 'reviews')}
          ${navLink('reports',       '#', ICONS.phone,     'تحديثات واقتراحات الأرقام 📞', ['reports', 'phone-suggestions'].includes(section))}
          ${navLink('verification',  '#', ICONS.shield,    'طلبات التوثيق',  section === 'verification')}
          ${navLink('categories',    '#', ICONS.folder,    'التصنيفات',       section === 'categories')}
          ${navLink('users',         '#', ICONS.users,     'المستخدمون',      section === 'users')}
          ${navLink('coin-purchases','#', ICONS.coins,     'شراء الذهبيات 🪙', section === 'coin-purchases')}
          ${navLink('offers',        '#', ICONS.tag,       'العروض',          section === 'offers')}
          ${navLink('ads',           '#', ICONS.megaphone, 'الإعلانات والترويج', section === 'ads')}
          ${navLink('settings',      '#', ICONS.cog,       'الإعدادات',       section === 'settings')}

          <div class="dashboard-nav-section" style="color:rgba(255,255,255,0.4)">العودة</div>
          <a href="../dashboard.html" class="dashboard-nav-item" style="color:rgba(255,255,255,0.7)">
            <span style="display:inline-flex;align-items:center">${ICONS.home}</span>
            <span>لوحة المستخدم</span>
          </a>
          <a href="../index.html" class="dashboard-nav-item" style="color:rgba(255,255,255,0.7)">
            <span style="display:inline-flex;align-items:center">${ICONS.globe}</span>
            <span>الصفحة الرئيسية</span>
          </a>
        </nav>
      </aside>

      <!-- Main Content Area -->
      <main class="dashboard-content" id="admin-main-area">

        <!-- Smart Standalone PWA Install Banner for Admin -->
        <div id="admin-pwa-top-banner" style="display:none;background:linear-gradient(135deg,#0284C7,#0369A1);border-radius:14px;padding:12px 16px;margin-bottom:16px;box-shadow:0 4px 15px rgba(2,132,199,0.25);color:#fff;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:24px">📲</span>
            <div>
              <div style="font-weight:800;font-size:13.5px">تثبيت تطبيق إدارة الدليل على هاتفك</div>
              <div style="font-size:11.5px;opacity:0.9">تطبيق مستقل وسريع جداً مخصص للمشرفين والمسؤولين</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" id="btn-trigger-admin-install-banner" class="btn" style="background:#fff;color:#0369A1;font-weight:800;font-size:12.5px;padding:6px 14px;border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,0.1)">
              تثبيت الآن ⬇️
            </button>
            <button type="button" id="btn-dismiss-admin-install-banner" style="background:none;border:none;color:#fff;font-size:16px;cursor:pointer;opacity:0.8;padding:4px">✕</button>
          </div>
        </div>

        <!-- Sticky Quick Jump Chip Bar for All Admin Sections -->
        <div class="admin-quick-nav-wrapper" id="admin-quick-nav-bar">
          <div class="admin-quick-nav-track">
            <button type="button" class="admin-quick-chip ${section === 'overview' ? 'active' : ''}" data-admin-sec="overview"><span>📊 الإحصائيات</span></button>
            <button type="button" class="admin-quick-chip ${section === 'integrity' ? 'active' : ''}" data-admin-sec="integrity"><span>🛡️ سلامة قاعدة البيانات</span></button>
            <button type="button" class="admin-quick-chip ${section === 'places' ? 'active' : ''}" data-admin-sec="places"><span>📍 الأماكن والأنشطة</span></button>
            <button type="button" class="admin-quick-chip ${['reports', 'phone-suggestions'].includes(section) ? 'active' : ''}" data-admin-sec="reports">
              <span>📞 اقتراحات الأرقام</span>
              <span class="admin-nav-badge" data-badge-sec="reports" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'job-seekers' ? 'active' : ''}" data-admin-sec="job-seekers"><span>💼 الباحثون عن عمل</span></button>
            <button type="button" class="admin-quick-chip ${section === 'jobs' ? 'active' : ''}" data-admin-sec="jobs"><span>📢 الوظائف الشاغرة</span></button>
            <button type="button" class="admin-quick-chip ${section === 'live-news' ? 'active' : ''}" data-admin-sec="live-news"><span>🔥 يحدث الآن</span></button>
            <button type="button" class="admin-quick-chip ${section === 'products' ? 'active' : ''}" data-admin-sec="products">
              <span>🛍️ مراجعة المنتجات</span>
              <span class="admin-nav-badge" data-badge-sec="products" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'reviews' ? 'active' : ''}" data-admin-sec="reviews">
              <span>⭐ التقييمات</span>
              <span class="admin-nav-badge" data-badge-sec="reviews" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'verification' ? 'active' : ''}" data-admin-sec="verification">
              <span>🛡️ طلبات التوثيق</span>
              <span class="admin-nav-badge" data-badge-sec="verification" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'categories' ? 'active' : ''}" data-admin-sec="categories">
              <span>📁 التصنيفات</span>
              <span class="admin-nav-badge" data-badge-sec="categories" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'users' ? 'active' : ''}" data-admin-sec="users"><span>👥 المستخدمين والحظر</span></button>
            <button type="button" class="admin-quick-chip ${section === 'coin-purchases' ? 'active' : ''}" data-admin-sec="coin-purchases">
              <span>🪙 شراء الذهبيات</span>
              <span class="admin-nav-badge" data-badge-sec="coin-purchases" style="display:none"></span>
            </button>
            <button type="button" class="admin-quick-chip ${section === 'offers' ? 'active' : ''}" data-admin-sec="offers"><span>🏷️ العروض والخصومات</span></button>
            <button type="button" class="admin-quick-chip ${section === 'ads' ? 'active' : ''}" data-admin-sec="ads"><span>📢 الإعلانات والترويج</span></button>
            <button type="button" class="admin-quick-chip ${section === 'settings' ? 'active' : ''}" data-admin-sec="settings"><span>⚙️ الإعدادات العامة</span></button>
          </div>
        </div>

        <!-- Dynamic Content Mount Point -->
        <div id="admin-section-content-mount">
          <div style="display:flex;align-items:center;justify-content:center;min-height:50vh">
            <div class="spinner spinner-lg"></div>
          </div>
        </div>
      </main>

      <!-- Admin Mobile Bottom Bar (Direct access to Verification, Ads, Integrity, Places) -->
      <nav class="admin-mobile-bottom-bar" id="admin-mobile-bottom-nav" aria-label="شريط إدارة الهاتف">
        <button type="button" class="admin-bottom-tab ${section === 'overview' ? 'active' : ''}" data-admin-sec="overview">
          <span class="admin-bottom-tab__icon">${ICONS.chart}</span>
          <span class="admin-bottom-tab__label">الإحصائيات</span>
        </button>
        <button type="button" class="admin-bottom-tab ${section === 'places' ? 'active' : ''}" data-admin-sec="places">
          <span class="admin-bottom-tab__icon">${ICONS.pin}</span>
          <span class="admin-bottom-tab__label">الأماكن</span>
        </button>
        <button type="button" class="admin-bottom-tab ${section === 'verification' ? 'active' : ''}" data-admin-sec="verification" style="position:relative">
          <span class="admin-bottom-tab__icon">${ICONS.shield}</span>
          <span class="admin-bottom-tab__label">التوثيق</span>
          <span class="admin-nav-badge" data-badge-sec="verification" style="display:none"></span>
        </button>
        <button type="button" class="admin-bottom-tab ${section === 'ads' ? 'active' : ''}" data-admin-sec="ads">
          <span class="admin-bottom-tab__icon">${ICONS.megaphone}</span>
          <span class="admin-bottom-tab__label">الإعلانات</span>
        </button>
        <button type="button" class="admin-bottom-tab ${section === 'integrity' ? 'active' : ''}" data-admin-sec="integrity">
          <span class="admin-bottom-tab__icon">${ICONS.shield}</span>
          <span class="admin-bottom-tab__label">سلامة قاعدة البيانات</span>
        </button>
        <button type="button" class="admin-bottom-tab ${['products', 'reviews', 'categories', 'users', 'offers', 'settings', 'live-news'].includes(section) ? 'active' : ''}" id="btn-admin-open-more-sheet" data-admin-action="open-more" aria-label="المزيد من الأقسام" style="position:relative">
          <span class="admin-bottom-tab__icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
          </span>
          <span class="admin-bottom-tab__label">المزيد ⋯</span>
          <span class="admin-nav-badge" data-badge-sec="more" style="display:none"></span>
        </button>
      </nav>

      <!-- Admin "المزيد" Drawer Bottom Sheet -->
      <div class="admin-more-sheet-backdrop" id="admin-more-sheet-backdrop">
        <div class="admin-more-sheet" role="dialog" aria-modal="true" aria-label="كافة أقسام الإدارة">
          <div class="admin-sheet-handle"></div>
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px">
            <div style="font-weight:800;font-size:15px;color:#F5A623;display:flex;align-items:center;gap:6px">
              <span>⚙️</span>
              <span>كافة أقسام لوحة الإدارة</span>
            </div>
            <button type="button" id="btn-close-admin-more-sheet" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:4px">✕</button>
          </div>

          <div class="admin-sheet-grid">
            <button type="button" class="admin-sheet-item" data-admin-sec="reports" style="position:relative;background:rgba(2,132,199,0.18);border-color:#0284C7">
              <span>📞</span>
              <span style="color:#38BDF8;font-weight:800">اقتراحات الأرقام</span>
              <span class="admin-nav-badge" data-badge-sec="reports" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="verification" style="position:relative;background:rgba(16,185,129,0.15);border-color:#10B981">
              <span>🛡️</span>
              <span style="color:#10B981;font-weight:800">طلبات التوثيق</span>
              <span class="admin-nav-badge" data-badge-sec="verification" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="coin-purchases" style="position:relative;background:rgba(245,166,35,0.18);border-color:#F5A623">
              <span>🪙</span>
              <span style="color:#F5A623;font-weight:800">شراء الذهبيات</span>
              <span class="admin-nav-badge" data-badge-sec="coin-purchases" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="ads" style="background:rgba(245,166,35,0.15);border-color:#F5A623">
              <span>📢</span>
              <span style="color:#F5A623;font-weight:800">الإعلانات والترويج</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="integrity" style="background:rgba(2,132,199,0.15);border-color:#0284C7">
              <span>🛡️</span>
              <span style="color:#0284C7;font-weight:800">سلامة وتناسق Turso</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="places">
              <span>📍</span>
              <span>الأماكن والأنشطة</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="services-hub" style="position:relative">
              <span>⚡</span>
              <span>الخدمات والمتاحين</span>
              <span class="admin-nav-badge" data-badge-sec="services-hub" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="job-seekers">
              <span>💼</span>
              <span>الباحثون عن عمل</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="jobs">
              <span>📢</span>
              <span>الوظائف الشاغرة</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="reviews" style="position:relative">
              <span>⭐</span>
              <span>التقييمات</span>
              <span class="admin-nav-badge" data-badge-sec="reviews" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="products" style="position:relative">
              <span>🛍️</span>
              <span>المنتجات</span>
              <span class="admin-nav-badge" data-badge-sec="products" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="categories" style="position:relative">
              <span>📁</span>
              <span>التصنيفات</span>
              <span class="admin-nav-badge" data-badge-sec="categories" style="display:none"></span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="users">
              <span>👥</span>
              <span>المستخدمين</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="offers">
              <span>🏷️</span>
              <span>العروض</span>
            </button>
            <button type="button" class="admin-sheet-item" data-admin-sec="settings">
              <span>⚙️</span>
              <span>الإعدادات</span>
            </button>
            <a href="../dashboard.html" class="admin-sheet-item" style="background:rgba(2,132,199,0.1);border-color:rgba(2,132,199,0.4)">
              <span>👤</span>
              <span>لوحة حسابي</span>
            </a>
            <a href="../index.html" class="admin-sheet-item" style="background:rgba(255,255,255,0.05)">
              <span>🌐</span>
              <span>الرئيسية</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  setupAdminNavigation();

  // Detect if already installed / standalone
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const banner = document.getElementById('admin-pwa-top-banner');
  
  if (!isStandalone && banner && !sessionStorage.getItem('admin_pwa_banner_dismissed')) {
    banner.style.display = 'flex';
  }

  document.getElementById('btn-dismiss-admin-install-banner')?.addEventListener('click', () => {
    if (banner) banner.style.display = 'none';
    sessionStorage.setItem('admin_pwa_banner_dismissed', 'true');
  });

  document.getElementById('btn-trigger-admin-install-banner')?.addEventListener('click', async () => {
    if (_adminDeferredPrompt) {
      _adminDeferredPrompt.prompt();
      const { outcome } = await _adminDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        toast.success('تم تثبيت تطبيق لوحة إدارة الدليل بنجاح! 📲');
        if (banner) banner.style.display = 'none';
      }
      _adminDeferredPrompt = null;
    } else {
      toast.info('لتثبيت تطبيق الإدارة: افتح قائمة المتصفح (⋮) واختر "إضافة إلى الشاشة الرئيسية" أو "تثبيت التطبيق"');
    }
  });
  
  await switchAdminSection(_currentSection, false);
  preloadAdminData();
  startAdminBadgesPolling();
}

/**
 * Instant SPA Section Switcher (0ms perceived latency)
 */
async function switchAdminSection(sectionName, pushState = true) {
  _currentSection = sectionName;
  const $main = document.getElementById('admin-main-area');
  if (!$main) return;

  if (pushState) {
    const newUrl = sectionName === 'overview' ? window.location.pathname : `${window.location.pathname}?section=${sectionName}`;
    history.pushState({ section: sectionName }, '', newUrl);
  }

  document.querySelectorAll('#admin-sidebar-nav .dashboard-nav-item[data-section]').forEach(el => {
    el.classList.toggle('active', el.getAttribute('data-section') === sectionName);
  });

  // Update mobile bottom nav
  document.querySelectorAll('#admin-mobile-bottom-nav .admin-bottom-tab[data-admin-sec]').forEach(el => {
    el.classList.toggle('active', el.getAttribute('data-admin-sec') === sectionName);
  });

  // Update sticky quick-nav chips
  document.querySelectorAll('#admin-quick-nav-bar .admin-quick-chip[data-admin-sec]').forEach(el => {
    el.classList.toggle('active', el.getAttribute('data-admin-sec') === sectionName);
  });

  try {
    if      (sectionName === 'overview')      await renderAdminOverview($main);
    else if (sectionName === 'integrity')     await renderAdminIntegrity($main);
    else if (sectionName === 'places')        await renderAdminPlaces($main);
    else if (sectionName === 'products')      await renderAdminProducts($main);
    else if (sectionName === 'services-hub' || sectionName === 'live-news') await renderAdminServicesHub($main);
    else if (sectionName === 'job-seekers')   await renderAdminJobSeekers($main);
    else if (sectionName === 'jobs')          await renderAdminJobs($main);
    else if (sectionName === 'reviews')       await renderAdminReviews($main);
    else if (sectionName === 'verification')  await renderAdminVerification($main);
    else if (sectionName === 'reports' || sectionName === 'phone-suggestions') await renderAdminReports($main);
    else if (sectionName === 'categories')    await renderAdminCategories($main);
    else if (sectionName === 'users')         await renderAdminUsers($main);
    else if (sectionName === 'coin-purchases') await renderAdminCoinPurchases($main);
    else if (sectionName === 'offers')        await renderAdminOffers($main);
    else if (sectionName === 'ads')           await renderAdminAds($main);
    else if (sectionName === 'settings')      await renderAdminSettings($main);
    else                                      await renderAdminOverview($main);
  } catch (err) {
    console.error('[Admin] Switch section error:', err);
    $main.innerHTML = `
      <div class="empty-state" style="margin-top:60px">
        <span class="empty-state__icon">⚠️</span>
        <h3>حدث خطأ أثناء تحميل البيانات</h3>
        <p style="color:var(--danger);max-width:440px;margin:.5rem auto">${escHtml(err.message || 'تعذر عرض القسم')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()" style="margin-top:16px">إعادة المحاولة</button>
      </div>
    `;
  }
}

function setupAdminNavigation() {
  const nav = document.getElementById('admin-sidebar-nav');
  if (nav && !nav.dataset.listening) {
    nav.dataset.listening = 'true';
    nav.addEventListener('click', (e) => {
      const link = e.target.closest('a[data-section]');
      if (link) {
        e.preventDefault();
        const section = link.getAttribute('data-section');
        switchAdminSection(section, true);
      }
    });
  }

  // Sticky Quick-Nav Chip Bar Listeners
  const quickBar = document.getElementById('admin-quick-nav-bar');
  if (quickBar && !quickBar.dataset.listening) {
    quickBar.dataset.listening = 'true';
    quickBar.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-admin-sec]');
      if (chip) {
        e.preventDefault();
        const sec = chip.getAttribute('data-admin-sec');
        switchAdminSection(sec, true);
      }
    });
  }

  // Mobile Bottom Nav & More Sheet Listeners
  const mobileNav = document.getElementById('admin-mobile-bottom-nav');
  const moreSheetBackdrop = document.getElementById('admin-more-sheet-backdrop');
  const btnOpenMore = document.getElementById('btn-admin-open-more-sheet');
  const btnCloseMore = document.getElementById('btn-close-admin-more-sheet');

  function openMoreSheet() {
    if (moreSheetBackdrop) moreSheetBackdrop.classList.add('visible');
  }

  function closeMoreSheet() {
    if (moreSheetBackdrop) moreSheetBackdrop.classList.remove('visible');
  }

  btnOpenMore?.addEventListener('click', openMoreSheet);
  btnCloseMore?.addEventListener('click', closeMoreSheet);
  moreSheetBackdrop?.addEventListener('click', (e) => {
    if (e.target === moreSheetBackdrop) closeMoreSheet();
  });

  document.querySelectorAll('.admin-sheet-item[data-admin-sec]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const sec = btn.getAttribute('data-admin-sec');
      closeMoreSheet();
      switchAdminSection(sec, true);
    });
  });

  if (mobileNav && !mobileNav.dataset.listening) {
    mobileNav.dataset.listening = 'true';
    mobileNav.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-sec]');
      if (btn) {
        e.preventDefault();
        const section = btn.getAttribute('data-admin-sec');
        closeMoreSheet();
        switchAdminSection(section, true);
      }
    });
  }

  // Delegated listener for all [data-admin-sec] elements across the page (shortcuts, tables, links)
  if (typeof document !== 'undefined' && !document.body.dataset.adminSecListening) {
    document.body.dataset.adminSecListening = 'true';
    document.body.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-sec]');
      if (!btn) return;
      // Skip if inside elements that have their own specific handlers
      if (btn.closest('#admin-quick-nav-bar, #admin-mobile-bottom-nav, #admin-more-sheet-backdrop')) return;
      e.preventDefault();
      const sec = btn.getAttribute('data-admin-sec');
      if (sec) {
        closeMoreSheet();
        switchAdminSection(sec, true);
      }
    });
  }

  // Admin PWA Standalone Install Trigger
  let _adminDeferredPrompt = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      _adminDeferredPrompt = e;
    });
  }

  document.getElementById('btn-admin-pwa-install-app')?.addEventListener('click', async () => {
    if (_adminDeferredPrompt) {
      _adminDeferredPrompt.prompt();
      const { outcome } = await _adminDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        toast.success('تم تثبيت تطبيق لوحة إدارة الدليل بنجاح! 📲');
      }
      _adminDeferredPrompt = null;
    }
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
      const params = new URLSearchParams(location.search);
      const section = params.get('section') || 'overview';
      switchAdminSection(section, false);
    });
  }
}

// ─────────────────────────────────────────────
//  SMART ADMIN NOTIFICATION BADGE ENGINE
// ─────────────────────────────────────────────
let _adminBadgesTimer = null;

function ensureAdminBadgeStyles() {
  if (typeof document === 'undefined' || document.getElementById('admin-nav-badges-style')) return;
  const s = document.createElement('style');
  s.id = 'admin-nav-badges-style';
  s.textContent = `
    .admin-nav-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 20px;
      height: 20px;
      padding: 0 6px;
      font-size: 11px;
      font-weight: 900;
      border-radius: 9999px;
      background: linear-gradient(135deg, #EF4444 0%, #DC2626 100%);
      color: #ffffff !important;
      margin-right: auto;
      box-shadow: 0 2px 8px rgba(239, 68, 68, 0.45);
      animation: adminBadgePulse 2.2s infinite ease-in-out;
      line-height: 1;
      pointer-events: none;
    }
    @keyframes adminBadgePulse {
      0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.6); }
      50% { transform: scale(1.1); box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
      100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
    }
    .admin-quick-chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .admin-quick-chip .admin-nav-badge {
      margin-right: 2px;
      min-width: 17px;
      height: 17px;
      font-size: 10px;
      padding: 0 4px;
    }
    .admin-bottom-tab {
      position: relative;
    }
    .admin-bottom-tab .admin-nav-badge {
      position: absolute;
      top: 2px;
      left: calc(50% - 18px);
      min-width: 16px;
      height: 16px;
      font-size: 9.5px;
      padding: 0 4px;
    }
    .admin-sheet-item {
      position: relative;
    }
    .admin-sheet-item .admin-nav-badge {
      position: absolute;
      top: 6px;
      left: 6px;
      font-size: 10px;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
    }
  `;
  document.head.appendChild(s);
}

function applyBadgeCount(sectionKey, count) {
  const badges = document.querySelectorAll(`.admin-nav-badge[data-badge-sec="${sectionKey}"]`);
  badges.forEach(badge => {
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.style.display = 'inline-flex';
      badge.title = `${count} طلب جديد بانتظار المراجعة`;
    } else {
      badge.textContent = '';
      badge.style.display = 'none';
      badge.title = '';
    }
  });
}

async function updateAdminNotificationBadges() {
  try {
    ensureAdminBadgeStyles();
    const token = await getIdToken().catch(() => null);
    
    // Fetch all pending indicators in parallel with graceful catch
    const [purchasesRes, verifReqs, phoneReps, products, reviews, catReqs, serviceReqs] = await Promise.all([
      token ? api.get('/api/coins/purchases', token).catch(() => ({ data: [] })) : { data: [] },
      getVerificationRequestsTurso().catch(() => ({})),
      getAdminPhoneReports().catch(() => []),
      getAllProducts().catch(() => []),
      getAllReviews().catch(() => []),
      getCategoryRequestsTurso().catch(() => ({})),
      fetchServiceRequests().catch(() => [])
    ]);

    // 1. Coin Purchases
    const pendingPurchases = (purchasesRes?.data || []).filter(p => p.status === 'pending').length;
    applyBadgeCount('coin-purchases', pendingPurchases);

    // 2. Verifications
    const verifList = Object.values(verifReqs || {});
    const pendingVerifs = verifList.filter(v => v.status === 'pending').length;
    applyBadgeCount('verification', pendingVerifs);

    // 3. Phone Reports
    const repList = Array.isArray(phoneReps) ? phoneReps : Object.values(phoneReps || {});
    const pendingPhone = repList.filter(r => r.status === 'pending').length;
    applyBadgeCount('reports', pendingPhone);

    // 4. Products
    const prodList = Array.isArray(products) ? products : Object.values(products || {});
    const pendingProds = prodList.filter(p => p.status === 'pending').length;
    applyBadgeCount('products', pendingProds);

    // 5. Reviews
    const revList = Array.isArray(reviews) ? reviews : Object.values(reviews || {});
    const reportedReviews = revList.filter(r => r.isReported || r.is_reported || r.status === 'pending').length;
    applyBadgeCount('reviews', reportedReviews);

    // 6. Categories
    const catList = Object.values(catReqs || {});
    const pendingCats = catList.filter(c => c.status === 'pending').length;
    applyBadgeCount('categories', pendingCats);

    // 7. Services Hub
    const sList = Array.isArray(serviceReqs) ? serviceReqs : Object.values(serviceReqs || {});
    const pendingServices = sList.filter(s => s.status === 'pending').length;
    applyBadgeCount('services-hub', pendingServices);

    // Also update "المزيد" button badge if any section in the drawer has pending items!
    const moreDrawerPending = pendingPurchases + pendingProds + reportedReviews + pendingCats;
    applyBadgeCount('more', moreDrawerPending);
  } catch (err) {
    console.debug('[Admin Badges Error]:', err?.message || err);
  }
}

function startAdminBadgesPolling() {
  ensureAdminBadgeStyles();
  updateAdminNotificationBadges();
  if (_adminBadgesTimer) clearInterval(_adminBadgesTimer);
  _adminBadgesTimer = setInterval(updateAdminNotificationBadges, 35000); // refresh every 35s
}

if (typeof window !== 'undefined') {
  window.updateAdminNotificationBadges = updateAdminNotificationBadges;
  window.refreshCurrentAdminSection = () => {
    updateAdminNotificationBadges();
    return switchAdminSection(_currentSection, false);
  };

  window.adminBanPlaceAction = (placeId, placeName) => {
    const modal = showModal({
      title: `🚫 حظر المكان: ${escHtml(placeName)}`,
      size: 'md',
      content: `
        <form id="form-ban-place" style="display:flex;flex-direction:column;gap:14px" onsubmit="return false">
          <div style="font-size:13px;color:var(--text-secondary);line-height:1.6;background:var(--surface-2);padding:10px 14px;border-radius:var(--radius-md)">
            ⚠️ <strong>تنبيه:</strong> عند حظر هذا المكان، سيتم إخفاؤه تماماً من كافة صفحات الدليل والبحث والتصنيفات طوال فترة الحظر.
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">نوع ومدة الحظر <span class="required">*</span></label>
            <select id="ban-place-type" class="form-select">
              <option value="temp_7">حظر مؤقت لمدة 7 أيام</option>
              <option value="temp_14">حظر مؤقت لمدة 14 يوماً</option>
              <option value="temp_30" selected>حظر مؤقت لمدة شهر (30 يوماً)</option>
              <option value="temp_90">حظر مؤقت لمدة 3 أشهر (90 يوماً)</option>
              <option value="permanent">🚫 حظر نهائي دائم</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">سبب الحظر (ملاحظات الإدارة) <span class="required">*</span></label>
            <textarea id="ban-place-reason" class="form-textarea" rows="3" placeholder="اكتب سبب الحظر هنا..." required>مخالفة شروط وسياسات الاستخدام ونشر محتوى غير مصرح به</textarea>
          </div>
        </form>
      `,
      buttons: [
        {
          label: '🚫 تطبيق الحظر فوراً',
          type: 'danger',
          closeOnClick: false,
          onClick: async () => {
            const typeVal = document.getElementById('ban-place-type')?.value;
            const reason = document.getElementById('ban-place-reason')?.value.trim();
            const isPermanent = typeVal === 'permanent';
            let durationDays = 30;
            if (typeVal === 'temp_7') durationDays = 7;
            else if (typeVal === 'temp_14') durationDays = 14;
            else if (typeVal === 'temp_30') durationDays = 30;
            else if (typeVal === 'temp_90') durationDays = 90;

            try {
              toast.info('جاري تطبيق الحظر...');
              await adminBanPlace(placeId, {
                type: isPermanent ? 'permanent' : 'temporary',
                durationDays,
                reason
              });
              toast.success('تم حظر المكان بنجاح وإخفاؤه من الدليل 🚫');
              modal.close();
              adminCache.places = null;
              await renderAdminPlaces(document.getElementById('admin-main-area'));
            } catch (err) {
              toast.error(err.message || 'فشل تطبيق الحظر');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });
  };

  window.adminUnbanPlaceAction = async (placeId) => {
    const ok = await showConfirm({
      title: 'إلغاء حظر المكان',
      message: 'هل أنت متأكد من إلغاء الحظر وإعادة هذا المكان للظهور في الدليل والبحث فوراً؟',
      confirmText: 'نعم، فك الحظر',
      cancelText: 'تراجع'
    });
    if (ok) {
      try {
        await adminUnbanPlace(placeId);
        toast.success('تم إلغاء الحظر وإعادة المكان للدليل بنجاح ✅');
        adminCache.places = null;
        await renderAdminPlaces(document.getElementById('admin-main-area'));
      } catch (err) {
        toast.error(err.message || 'فشل إلغاء الحظر');
      }
    }
  };
}

// ─────────────────────────────────────────────
//  1. OVERVIEW & STATISTICS SECTION (نظرة عامة والإحصائيات)
// ─────────────────────────────────────────────
async function renderAdminOverview($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  try {
    if (!adminCache.places || !adminCache.users || !adminCache.products || !adminCache.offers) {
      const [places, users, products, offers, reviews, cats, news] = await Promise.all([
        loadAdminPlacesMap(),
        getAllUsersTurso(),
        getAllProducts(),
        dbGet('offers').catch(() => ({})),
        getAllReviews().catch(() => []),
        getCategories().catch(() => []),
        getPublishedLiveNews({ limit: 100 }).catch(() => [])
      ]);
      adminCache.places = places || {};
      adminCache.users = users || {};
      adminCache.products = products || [];
      adminCache.offers = offers || {};
        adminCache.categories = cats || [];
      adminCache.liveNews = news || [];
    }

    const placesList = Object.values(adminCache.places || {});
    const usersList = Object.values(adminCache.users || {});
    const productsList = Array.isArray(adminCache.products) ? adminCache.products : [];
    const offersList = Object.values(adminCache.offers || {});
    const reviewsList = adminCache.reviews || [];
    const newsList = adminCache.liveNews || [];

    const totalPlaces = placesList.length;
    const verifiedPlaces = placesList.filter(p => p.isVerified).length;
    const sponsoredPlaces = placesList.filter(p => p.isSponsored && (!p.sponsoredUntil || p.sponsoredUntil > Date.now())).length;
    const totalUsers = usersList.length;
    const totalProducts = productsList.length;
    const totalOffers = offersList.length;
    const totalReviews = reviewsList.length;
    const totalNews = newsList.length;

    // Recent Places (last 5)
    const recentPlaces = [...placesList]
      .sort((a, b) => (Number(b.createdAt || b.updatedAt || 0)) - (Number(a.createdAt || a.updatedAt || 0)))
      .slice(0, 5);

    $container.innerHTML = `
      <div class="admin-fade-in">
        
        <!-- Welcome Header -->
        <div class="dashboard-header" style="margin-bottom:24px">
          <div>
            <h1 class="dashboard-header__title" style="color:#FFFFFF;font-weight:900;display:flex;align-items:center;gap:10px">
              <span>📊</span>
              <span>لوحة الإحصائيات ونظرة عامة</span>
            </h1>
            <div class="dashboard-header__subtitle" style="color:#CBD5E1;font-size:13.5px">
              متابعة حية وشاملة لكافة أنشطة دليل المنزلة والمطرية الرقمي
            </div>
          </div>
        </div>

        <!-- 8 Stat Cards Grid -->
        <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;margin-bottom:28px">
          
          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">إجمالي الأماكن</span>
              <span style="font-size:22px">📍</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#FFFFFF">${totalPlaces.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#38BDF8;margin-top:4px">${verifiedPlaces} مكان موثق رسمي</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">الأماكن الموثقة</span>
              <span style="font-size:22px">👑</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#10B981">${verifiedPlaces.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#34D399;margin-top:4px">موثقة بالعلامة الزرقاء</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">إعلانات نشطة مدفوعة</span>
              <span style="font-size:22px">📢</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#F5A623">${sponsoredPlaces.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#FBBF24;margin-top:4px">تتصدر نتائج البحث أولاً</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">المستخدمين المسجلين</span>
              <span style="font-size:22px">👥</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#8B5CF6">${totalUsers.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#A78BFA;margin-top:4px">حسابات نشطة بالمنصة</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">يحدث الآن (الأخبار)</span>
              <span style="font-size:22px">🔥</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#EF4444">${totalNews.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#F87171;margin-top:4px">تحديثات الطرق وماكينات ATM</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">العروض والخصومات</span>
              <span style="font-size:22px">🛒</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#EC4899">${totalOffers.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#F472B6;margin-top:4px">عروض حصرية نشطة</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">كتالوج المنتجات</span>
              <span style="font-size:22px">📦</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#06B6D4">${totalProducts.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#22D3EE;margin-top:4px">منتجات معروضة للجمهور</div>
          </div>

          <div class="stat-card" style="background:#0F2B48;border:1.5px solid #1E3A5F;border-radius:16px;padding:18px 20px;box-shadow:0 4px 20px rgba(0,0,0,0.15)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
              <span style="font-size:13px;color:#94A3B8;font-weight:700">التقييمات والآراء</span>
              <span style="font-size:22px">⭐</span>
            </div>
            <div style="font-size:2rem;font-weight:900;color:#F59E0B">${totalReviews.toLocaleString('ar-EG')}</div>
            <div style="font-size:12px;color:#FCD34D;margin-top:4px">تقييم ومراجعة موثوقة</div>
          </div>

        </div>

        <!-- Quick Shortcuts Grid -->
        <div style="background:#0F2B48;border-radius:18px;padding:22px;border:1px solid rgba(255,255,255,0.1);margin-bottom:28px">
          <h2 style="font-size:16px;font-weight:800;color:#FFFFFF;margin:0 0 16px 0;display:flex;align-items:center;gap:8px">
            <span>⚡</span>
            <span>روابط وإجراءات سريعة</span>
          </h2>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <a href="?section=places" data-admin-sec="places" class="btn btn-sm" style="background:#1B4F72;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              📍 إدارة الأماكن
            </a>
            <a href="?section=live-news" data-admin-sec="live-news" class="btn btn-sm" style="background:#EF4444;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              🔥 نشر خبر في يحدث الآن
            </a>
            <a href="?section=verification" data-admin-sec="verification" class="btn btn-sm" style="background:#10B981;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              👑 طلبات التوثيق
            </a>
            <a href="?section=users" data-admin-sec="users" class="btn btn-sm" style="background:#8B5CF6;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              👥 رتب ونقاط المستخدمين
            </a>
            <a href="?section=reviews" data-admin-sec="reviews" class="btn btn-sm" style="background:#F5A623;color:#0B1E30;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              ⭐ إدارة التقييمات
            </a>
            <a href="?section=reports" data-admin-sec="reports" class="btn btn-sm" style="background:#0EA5E9;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              📞 اقتراحات وتحديثات الأرقام
            </a>
            <a href="?section=settings" data-admin-sec="settings" class="btn btn-sm" style="background:#334155;color:#fff;border-radius:10px;font-weight:800;padding:8px 16px;text-decoration:none;cursor:pointer">
              ⚙️ إعدادات المنصة وبوت تليجرام
            </a>
          </div>
        </div>

        <!-- Recent Places Table -->
        <div style="background:#0F2B48;border-radius:18px;padding:22px;border:1px solid rgba(255,255,255,0.1)">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px">
            <h2 style="font-size:16px;font-weight:800;color:#FFFFFF;margin:0;display:flex;align-items:center;gap:8px">
              <span>🆕</span>
              <span>أحدث الأماكن المسجلة حديثاً</span>
            </h2>
            <a href="?section=places" data-admin-sec="places" style="color:#38BDF8;font-size:13px;font-weight:800;text-decoration:none;cursor:pointer">
              عرض كل الأماكن (${totalPlaces}) ←
            </a>
          </div>

          <div class="dashboard-table-wrapper" style="border-radius:12px;border:1px solid rgba(255,255,255,0.08);overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%">
            <table class="dashboard-table">
              <thead style="background:#0B1E30;color:#F8FAFC">
                <tr>
                  <th style="color:#F8FAFC;font-weight:800">اسم المكان</th>
                  <th style="color:#F8FAFC;font-weight:800">التصنيف</th>
                  <th style="color:#F8FAFC;font-weight:800">المنطقة</th>
                  <th style="color:#F8FAFC;font-weight:800">الهاتف</th>
                  <th style="color:#F8FAFC;font-weight:800">الحالة</th>
                </tr>
              </thead>
              <tbody>
                ${recentPlaces.map(p => `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.08)">
                    <td style="padding:10px 14px">
                      <strong style="color:#FFFFFF">${escHtml(p.name)}</strong>
                      ${p.isVerified ? '<span style="color:#10B981;font-size:11px;font-weight:800;margin-right:6px">✓ موثق</span>' : ''}
                    </td>
                    <td style="color:#E2E8F0;font-weight:700">${escHtml(p.categoryName || p.categoryId || 'عام')}</td>
                    <td style="color:#FCD34D;font-weight:800">📍 ${escHtml(p.area || 'المنزلة')}</td>
                    <td style="color:#38BDF8;font-weight:700">${escHtml(p.phone || '—')}</td>
                    <td>${renderStatusBadge(p.status || 'published')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;
  } catch (err) {
    console.error('[Admin] Error rendering overview:', err);
    $container.innerHTML = `
      <div class="empty-state" style="padding:3rem 1rem">
        <span class="empty-state__icon">⚠️</span>
        <h3>تعذر تحميل الإحصائيات</h3>
        <p style="color:var(--danger)">${escHtml(err.message || 'خطأ غير متوقع')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()">إعادة المحاولة</button>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────
//  PRELOAD & PLACES MANAGEMENT
// ─────────────────────────────────────────────
async function loadAdminPlacesMap() {
  try {
    const listMap = await getAdminPlacesTurso({ limit: 1000 });
    const list = Object.values(listMap || {});
    if (list.length > 0) {
      const map = {};
      list.forEach(p => {
        if (p) {
          const key = p.id || p._id || p._key;
          if (key) map[key] = { ...p, _id: key };
        }
      });
      return map;
    }
  } catch (err) {
    console.warn('[loadAdminPlacesMap] Admin fetch failed, attempting fallback:', err.message);
  }

  // Graceful fallback to getPublishedPlaces if admin query was empty or failed
  try {
    const pubList = await getPublishedPlaces({ limit: 1000 });
    const map = {};
    (pubList || []).forEach(p => {
      if (p) {
        const key = p.id || p._id || p._key;
        if (key) map[key] = { ...p, _id: key };
      }
    });
    return map;
  } catch (pubErr) {
    console.error('[loadAdminPlacesMap] Fallback failed:', pubErr.message);
    return {};
  }
}

async function preloadAdminData() {
  if (adminCache.isPreloaded) return;
  adminCache.isPreloaded = true;
  try {
    const [places, categories, settings, reviews] = await Promise.all([
      loadAdminPlacesMap(),
      getCategories().catch(() => []),
      getSettings().catch(() => ({})),
      getAllReviews().catch(() => [])
    ]);
    adminCache.places = places || {};
    adminCache.categories = categories || [];
    adminCache.settings = settings || {};
    adminCache.reviews = reviews || [];
  } catch (err) {
    console.debug('[Admin] Preload cached gracefully:', err.message);
  }
}

async function renderAdminPlaces($container) {
  if (!adminCache.places) {
    adminCache.places = await loadAdminPlacesMap();
  }
  
  // Sort places by Latest Added First (الأحدث إضافة أولاً في الأعلى)
  const allPlaces = Object.entries(adminCache.places || {})
    .map(([id, p]) => ({ ...p, _id: p._id || p.id || id }))
    .sort((a, b) => {
      const timeA = Number(a.createdAt || a.updatedAt || a.publishedAt || 0);
      const timeB = Number(b.createdAt || b.updatedAt || b.publishedAt || 0);
      return timeB - timeA;
    });

  let currentPage = 1;
  let pageSize = 25; // default 25 places per page for instant zero-lag rendering
  let filteredPlaces = [...allPlaces];

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="margin-bottom:20px">
        <div>
          <h1 class="dashboard-header__title" style="color:#FFFFFF;font-weight:900;display:flex;align-items:center;gap:8px">
            <span>📍</span>
            <span>إدارة الأماكن والأنشطة</span>
            <span class="badge" id="admin-places-total-badge" style="background:#F5A623;color:#0B1E30;font-size:13px;font-weight:900;padding:2px 10px;border-radius:9999px">
              ${allPlaces.length} مكان
            </span>
          </h1>
          <div class="dashboard-header__subtitle" style="color:#CBD5E1;font-size:13px">
            الأماكن مرتبة بالأحدث إضافة أولاً — نظام متطور يدعم آلاف الأماكن بسرعة فائقة وتصفح مرن
          </div>
        </div>
      </div>

      <!-- Search Filter & Actions -->
      <div class="filter-bar" style="margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;background:#0F2B48;padding:12px 16px;border-radius:14px;border:1px solid rgba(255,255,255,0.1)">
        <div style="flex:1;min-width:280px;max-width:500px;position:relative">
          <input type="search" id="admin-place-search" class="form-input" placeholder="🔍 بحث فوري بالاسم، المالك، المنطقة، الهاتف أو التصنيف..." style="width:100%;margin:0;background:#1B4F72;color:#fff;border-color:rgba(255,255,255,0.2);padding-left:36px" />
        </div>
        
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-success" id="btn-export-places-excel" style="display:inline-flex;align-items:center;gap:8px;font-weight:800;padding:10px 18px;background:#10B981;border-color:#10B981;color:#fff;border-radius:10px;box-shadow:0 3px 12px rgba(16,185,129,0.3);cursor:pointer;transition:all 0.2s" title="تصدير جميع بيانات الأنشطة والأماكن إلى ملف Excel منسق بالكامل بالحدود والألوان">
            <span style="font-size:16px">📊</span>
            <span>تصدير ملف Excel (.xlsx / .xls)</span>
          </button>
        </div>
      </div>

      <!-- Mobile Table Swipe Hint -->
      <div class="mobile-table-hint">
        <span>👉</span>
        <span>يمكنك سحب الجدول لليمين واليسار للتنقل بين كافة البيانات وأزرار التحكم</span>
        <span>👈</span>
      </div>

      <!-- Places Table -->
      <div class="dashboard-table-wrapper" style="background:#0F2B48;border-radius:14px;border:1px solid rgba(255,255,255,0.12);overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%;box-shadow:0 8px 24px rgba(0,0,0,0.2)">
        <table class="dashboard-table" style="color:#FFFFFF;width:100%;min-width:980px;border-collapse:collapse">
          <thead style="background:#0B1E30;color:#F8FAFC">
            <tr>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">المكان / المالك</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">التصنيف</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">المنطقة</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">إعلان مدفوع ⭐</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">التوثيق</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">نسبة الثقة</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px">الحالة</th>
              <th style="color:#F8FAFC;font-weight:800;padding:12px 14px;min-width:240px;white-space:nowrap">إجراءات</th>
            </tr>
          </thead>
          <tbody id="admin-places-tbody">
            <!-- Rows rendered dynamically by renderCurrentPage() -->
          </tbody>
        </table>
      </div>

      <!-- Pagination & Performance Controls -->
      <div id="admin-places-pagination-container" style="margin-top:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;background:#0F2B48;padding:12px 18px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);color:#fff">
        <div id="admin-places-page-info" style="font-size:13px;font-weight:700;color:#CBD5E1">
          جاري تجهيز الصفحات...
        </div>

        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:#CBD5E1">
            <span>عرض بالصفحة:</span>
            <select id="admin-places-page-size" class="form-select" style="width:auto;padding:5px 12px;margin:0;font-size:12.5px;font-weight:700;background:#1B4F72;color:#fff;border-color:rgba(255,255,255,0.2);border-radius:8px;cursor:pointer">
              <option value="25" selected>25 مكان</option>
              <option value="50">50 مكان</option>
              <option value="100">100 مكان</option>
              <option value="all">عرض الكل بدون تقسيم</option>
            </select>
          </div>

          <div id="admin-places-pagination-buttons" style="display:flex;align-items:center;gap:4px">
            <!-- Buttons dynamically generated -->
          </div>
        </div>
      </div>
    </div>
  `;

  const tbody = document.getElementById('admin-places-tbody');
  const pageInfo = document.getElementById('admin-places-page-info');
  const pageButtons = document.getElementById('admin-places-pagination-buttons');
  const pageSizeSelect = document.getElementById('admin-places-page-size');
  const searchInput = document.getElementById('admin-place-search');
  const totalBadge = document.getElementById('admin-places-total-badge');

  function renderCurrentPage() {
    const total = filteredPlaces.length;
    const isAll = pageSize === 'all';
    const numPageSize = isAll ? total : Number(pageSize);
    const totalPages = isAll ? 1 : Math.max(1, Math.ceil(total / numPageSize));

    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = isAll ? 0 : (currentPage - 1) * numPageSize;
    const endIdx = isAll ? total : Math.min(startIdx + numPageSize, total);
    const pagedItems = filteredPlaces.slice(startIdx, endIdx);

    if (tbody) tbody.innerHTML = renderAdminPlacesTableRows(pagedItems);

    if (pageInfo) {
      if (total === 0) {
        pageInfo.textContent = 'لا توجد نتائج مطابقة للبحث';
      } else {
        pageInfo.innerHTML = `عرض <strong style="color:#F5A623">${startIdx + 1}</strong> إلى <strong style="color:#F5A623">${endIdx}</strong> من إجمالي <strong style="color:#38BDF8">${total}</strong> مكان ${total !== allPlaces.length ? `(مفلترة من ${allPlaces.length})` : ''}`;
      }
    }

    if (totalBadge) {
      totalBadge.textContent = `${total} مكان`;
    }

    // Render Pagination Buttons
    if (pageButtons) {
      if (isAll || totalPages <= 1) {
        pageButtons.innerHTML = '';
      } else {
        let btnHtml = '';
        
        // Prev button
        const prevDisabled = currentPage <= 1;
        btnHtml += `<button type="button" class="btn btn-xs btn-page-nav" data-page="${currentPage - 1}" ${prevDisabled ? 'disabled style="opacity:0.4;cursor:not-allowed"' : 'style="cursor:pointer"'} style="background:#1B4F72;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:800">السابق ‹</button>`;

        // Smart range of pages (show max 5 surrounding page numbers)
        const startPage = Math.max(1, currentPage - 2);
        const endPage = Math.min(totalPages, startPage + 4);

        if (startPage > 1) {
          btnHtml += `<button type="button" class="btn btn-xs btn-page-num" data-page="1" style="background:#1B4F72;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:800">1</button>`;
          if (startPage > 2) btnHtml += `<span style="color:#64748B;padding:0 2px">…</span>`;
        }

        for (let p = startPage; p <= endPage; p++) {
          const isActive = p === currentPage;
          btnHtml += `<button type="button" class="btn btn-xs btn-page-num" data-page="${p}" style="background:${isActive ? '#F5A623' : '#1B4F72'};color:${isActive ? '#0B1E30' : '#fff'};border:none;border-radius:6px;padding:6px 10px;font-weight:900;cursor:pointer">${p}</button>`;
        }

        if (endPage < totalPages) {
          if (endPage < totalPages - 1) btnHtml += `<span style="color:#64748B;padding:0 2px">…</span>`;
          btnHtml += `<button type="button" class="btn btn-xs btn-page-num" data-page="${totalPages}" style="background:#1B4F72;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:800">${totalPages}</button>`;
        }

        // Next button
        const nextDisabled = currentPage >= totalPages;
        btnHtml += `<button type="button" class="btn btn-xs btn-page-nav" data-page="${currentPage + 1}" ${nextDisabled ? 'disabled style="opacity:0.4;cursor:not-allowed"' : 'style="cursor:pointer"'} style="background:#1B4F72;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:800">التالي ›</button>`;

        pageButtons.innerHTML = btnHtml;
      }
    }
  }

  // Delegated handler for pagination buttons
  pageButtons?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.disabled) return;
    const targetPage = Number(btn.getAttribute('data-page'));
    if (!isNaN(targetPage) && targetPage > 0) {
      currentPage = targetPage;
      renderCurrentPage();
      const tableWrapper = document.querySelector('.dashboard-table-wrapper');
      if (tableWrapper) tableWrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  // Page Size change handler
  pageSizeSelect?.addEventListener('change', (e) => {
    pageSize = e.target.value;
    currentPage = 1;
    renderCurrentPage();
  });

  // Fast Debounced Search Filter
  let searchTimer = null;
  searchInput?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = e.target.value.trim();
      if (!q) {
        filteredPlaces = [...allPlaces];
      } else {
        const normQ = normalizeArabic(q);
        const normDigits = q.replace(/[^0-9]/g, '');
        filteredPlaces = allPlaces.filter(p => {
          if (arabicMatch(p.name, q)) return true;
          if (normDigits && p.phone && p.phone.includes(normDigits)) return true;
          if (p.area && arabicMatch(p.area, q)) return true;
          if (p.address && arabicMatch(p.address, q)) return true;
          if (p.categoryName && arabicMatch(p.categoryName, q)) return true;
          if (p.categoryId && arabicMatch(p.categoryId, q)) return true;
          if (p.ownerName && arabicMatch(p.ownerName, q)) return true;
          if (p.ownerEmail && p.ownerEmail.toLowerCase().includes(q.toLowerCase())) return true;
          if (p.description && arabicMatch(p.description, q)) return true;
          return false;
        });
      }
      currentPage = 1;
      renderCurrentPage();
    }, 120);
  });

  // Delegated Click Event Listener on tbody for 100% Reliable Action Handling
  tbody?.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.getAttribute('data-action');
    const id = actionBtn.getAttribute('data-id');
    if (!id) return;

    if (action === 'edit') {
      if (typeof window.editPlaceAdmin === 'function') window.editPlaceAdmin(id);
    } else if (action === 'delete') {
      if (typeof window.deletePlaceAdmin === 'function') window.deletePlaceAdmin(id);
    } else if (action === 'transfer') {
      if (typeof window.transferPlaceOwnershipAdmin === 'function') window.transferPlaceOwnershipAdmin(id);
    } else if (action === 'ban') {
      const placeName = actionBtn.getAttribute('data-name') || '';
      if (typeof window.adminBanPlaceAction === 'function') window.adminBanPlaceAction(id, placeName);
    } else if (action === 'unban') {
      if (typeof window.adminUnbanPlaceAction === 'function') window.adminUnbanPlaceAction(id);
    } else if (action === 'toggle-sponsored') {
      const status = actionBtn.getAttribute('data-status') === 'true';
      if (typeof window.togglePlaceSponsored === 'function') window.togglePlaceSponsored(id, status);
    } else if (action === 'toggle-verify') {
      const status = actionBtn.getAttribute('data-status') === 'true';
      if (typeof window.togglePlaceVerification === 'function') window.togglePlaceVerification(id, status);
    } else if (action === 'save-trust') {
      const input = actionBtn.closest('td')?.querySelector('[data-trust-input]');
      const score = input ? Number(input.value) : NaN;
      if (typeof window.savePlaceTrustScore === 'function') window.savePlaceTrustScore(id, score);
    } else if (action === 'analytics') {
      if (typeof window.viewPlaceAnalyticsAdmin === 'function') window.viewPlaceAnalyticsAdmin(id);
    } else if (action === 'add-reviews') {
      openAdminBulkReviewsModal(allPlaces, () => {
        toast.success('تمت إضافة التقييمات بنجاح للمكان');
      }, id);
    }
  });

  document.getElementById('btn-export-places-excel')?.addEventListener('click', exportPlacesToExcel);

  // Initial render
  renderCurrentPage();
}

function renderAdminPlacesTableRows(places) {
  if (!places.length) {
    return '<tr><td colspan="8" class="text-center" style="color:#94A3B8;padding:2.5rem;font-weight:700">لا توجد أماكن مطابقة للبحث</td></tr>';
  }

  return places.map(p => {
    const isAtm = isAtmPlace(p);
    const isSpons = Boolean(p.isSponsored || p.isFeatured || p.isPromoted);
    const isExpired = isSpons && p.sponsoredUntil && p.sponsoredUntil <= Date.now();
    const isCurrentlyActive = isSpons && !isExpired;

    let buttonHtml = '';
    if (isAtm) {
      buttonHtml = `<span class="badge" style="background:#1B4F72;color:#38BDF8;font-size:11px;font-weight:800;padding:4px 8px;border-radius:6px">🏧 صراف آلي</span>`;
    } else if (isCurrentlyActive) {
      const expText = p.sponsoredUntil ? `ينتهي: ${formatDate(p.sponsoredUntil)}` : 'دائم';
      buttonHtml = `<button type="button" class="btn btn-xs" data-action="toggle-sponsored" data-id="${escAttr(p._id)}" data-status="false" style="background:#10B981;color:#fff;font-weight:800;border:none;border-radius:6px;padding:4px 8px;cursor:pointer" title="${expText} - انقر للإلغاء">⭐ نشط (${expText}) ✕</button>`;
    } else if (isExpired) {
      buttonHtml = `<button type="button" class="btn btn-xs" data-action="toggle-sponsored" data-id="${escAttr(p._id)}" data-status="true" style="background:#D97706;color:#fff;font-weight:800;border:none;border-radius:6px;padding:4px 8px;cursor:pointer" title="انتهت مدة الإعلان - انقر للتجديد">⚠️ انتهى الإعلان (تجديد)</button>`;
    } else {
      buttonHtml = `<button type="button" class="btn btn-xs" data-action="toggle-sponsored" data-id="${escAttr(p._id)}" data-status="true" style="background:#1E3A5F;color:#94A3B8;border:1px solid rgba(255,255,255,0.15);font-weight:800;border-radius:6px;padding:4px 8px;cursor:pointer" title="تعيين كإعلان مدفوع في قمة كل الصفحات">📢 تعيين كإعلان</button>`;
    }

    const banned = isPlaceBanned(p);
    let statusBadgeHtml = '';
    if (banned) {
      const banText = p.isPermanentlyBanned || !p.bannedUntil
        ? '🚫 محظور نهائياً'
        : `⏳ محظور حتى ${formatDate(p.bannedUntil)}`;
      statusBadgeHtml = `<span class="badge" style="background:#DC2626;color:#fff;font-weight:800;padding:4px 8px;border-radius:6px" title="${escAttr(p.banReason || 'مخالفة الشروط')}">${banText}</span>`;
    } else {
      statusBadgeHtml = renderStatusBadge(p.status || 'published');
    }

    let banButtonHtml = '';
    if (banned) {
      banButtonHtml = `<button type="button" class="btn btn-xs" data-action="unban" data-id="${escAttr(p._id)}" style="background:#10B981;color:#fff;border:none;font-weight:800;border-radius:6px;cursor:pointer;padding:5px 8px" title="إلغاء الحظر وإعادة المكان للدليل فوراً">✅ فك الحظر</button>`;
    } else {
      banButtonHtml = `<button type="button" class="btn btn-xs" data-action="ban" data-id="${escAttr(p._id)}" data-name="${escAttr(p.name)}" style="background:rgba(239,68,68,0.2);color:#F87171;border:1px solid #EF4444;font-weight:800;border-radius:6px;cursor:pointer;padding:5px 8px" title="حظر هذا المكان مؤقتاً أو نهائياً">🚫 حظر</button>`;
    }

    const targetSlug = p.slug || p._id || p.id;

    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.08);background:${banned ? 'rgba(239,68,68,0.1)' : 'transparent'}">
        <td style="padding:12px 14px">
          <strong style="color:#FFFFFF;font-size:14px;display:block;margin-bottom:2px">${escHtml(p.name)}</strong>
          ${p.phone ? `<div style="font-size:12px;color:#38BDF8;font-weight:700">📞 ${escHtml(p.phone)}</div>` : ''}
          <div style="font-size:11.5px;margin-top:4px">
            ${(p.ownerId || p.owner_id) 
              ? `<span style="color:#FBBF24;font-weight:800">👤 المالك: ${escHtml(p.ownerName || p.owner_name || p.ownerEmail || p.owner_email || (p.ownerId || p.owner_id).slice(0, 8))}</span>` 
              : `<span style="color:#94A3B8">👤 المالك: بدون مستخدم (المنصة)</span>`
            }
          </div>
        </td>
        <td style="color:#E2E8F0;font-weight:700;padding:12px 14px">${escHtml(p.categoryName || p.categoryId || 'عام')}</td>
        <td style="color:#FCD34D;font-weight:800;padding:12px 14px">📍 ${escHtml(p.area || 'المنزلة')}</td>
        <td style="padding:12px 14px">${buttonHtml}</td>
        <td style="padding:12px 14px">
          <button type="button" class="btn btn-xs" data-action="toggle-verify" data-id="${escAttr(p._id)}" data-status="${!p.isVerified}" style="background:${p.isVerified ? '#DC2626' : '#F5A623'};color:${p.isVerified ? '#fff' : '#0B1E30'};font-weight:800;border:none;border-radius:6px;padding:5px 10px;cursor:pointer;display:inline-flex;align-items:center;gap:4px">
            <span style="pointer-events:none;display:inline-flex">${p.isVerified ? ICONS.x : ICONS.shield}</span>
            <span>${p.isVerified ? 'إلغاء التوثيق' : 'توثيق'}</span>
          </button>
        </td>
        <td style="padding:10px 14px;min-width:145px">
          ${(() => {
            const calculatedTrust = Math.min(100,
              (p.isVerified ? 35 : 0) + (p.phone || p.whatsapp ? 15 : 0) +
              (((p.lat || p.latitude) && (p.lng || p.longitude)) ? 15 : 0) + (p.address ? 10 : 0) +
              ((p.coverImageUrl || p.logoUrl || p.cover_image_url || p.logo_url) ? 10 : 0) +
              ((p.workingHours || p.openHours || p.working_hours) ? 5 : 0) + (p.description ? 5 : 0) +
              ((Number(p.reviewCount || p.reviewsCount || 0) > 0) ? 5 : 0)
            );
            const hasManualTrust = p.trustScore != null || p.trust_score != null;
            const trust = hasManualTrust ? Math.max(0, Math.min(100, Number(p.trustScore ?? p.trust_score) || 0)) : calculatedTrust;
            const c = trust < 50 ? '#EF4444' : trust < 70 ? '#F59E0B' : '#10B981';
            return `<div style="display:flex;align-items:center;gap:6px">
              <input type="number" min="0" max="100" step="1" value="${trust}" data-trust-input="${escAttr(p._id)}" aria-label="نسبة الثقة" style="width:72px;padding:6px 7px;border-radius:7px;border:1px solid ${c};background:#102A43;color:#fff;font-weight:900;text-align:center">
              <button type="button" class="btn btn-xs" data-action="save-trust" data-id="${escAttr(p._id)}" style="background:${c};color:#fff;border:none;border-radius:7px;padding:6px 8px;font-weight:900;cursor:pointer" title="حفظ نسبة الثقة">حفظ</button>
            </div><div style="margin-top:4px;color:${c};font-size:10.5px;font-weight:800">${trust}/100</div>`;
          })()}
        </td>
        <td style="padding:12px 14px">${statusBadgeHtml}</td>
        <td style="padding:10px 14px;min-width:240px;white-space:nowrap">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:nowrap">
            ${banButtonHtml}
            <button type="button" class="btn btn-xs" data-action="analytics" data-id="${escAttr(p._id)}" style="background:#10B981;color:#fff;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;touch-action:manipulation" title="تقرير النشاط والإحصائيات"><span>📊</span></button>
            <button type="button" class="btn btn-xs" data-action="transfer" data-id="${escAttr(p._id)}" style="background:#8B5CF6;color:#fff;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;touch-action:manipulation" title="نقل ملكية هذا المكان لمستخدم مسجل"><span style="pointer-events:none;display:inline-flex">${ICONS.users}</span><span>نقل</span></button>
            <button type="button" class="btn btn-xs" data-action="edit" data-id="${escAttr(p._id)}" style="background:#0284C7;color:#fff;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation" title="تعديل كافة بيانات المكان أو الشخص"><span style="pointer-events:none;display:inline-flex">${ICONS.edit}</span></button>
            <a href="${getPlaceUrl(targetSlug)}" target="_blank" class="btn btn-xs" style="background:#334155;color:#fff;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation" title="عرض صفحة المكان"><span style="pointer-events:none;display:inline-flex">${ICONS.eye}</span></a>
            <button type="button" class="btn btn-xs" data-action="add-reviews" data-id="${escAttr(p._id || p.id)}" data-name="${escAttr(p.name)}" style="background:#F59E0B;color:#0B1E30;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;touch-action:manipulation" title="إضافة وتوليد تعليقات وتقييمات للمكان"><span style="pointer-events:none">💬⭐</span></button>
            <button type="button" class="btn btn-xs" data-action="delete" data-id="${escAttr(p._id)}" style="background:#EF4444;color:#fff;border:none;font-weight:800;border-radius:6px;padding:6px 9px;min-height:34px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation" title="حذف المكان"><span style="pointer-events:none;display:inline-flex">${ICONS.trash}</span></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

export async function exportPlacesToExcel() {
  const exportBtn = document.getElementById('btn-export-places-excel');
  if (exportBtn) {
    exportBtn.classList.add('loading');
    exportBtn.disabled = true;
  }

  try {
    if (!adminCache.places || !adminCache.users) {
      const [u, p] = await Promise.all([getAllUsersTurso(), loadAdminPlacesMap()]);
      adminCache.users = u || {};
      adminCache.places = p || {};
    }

    const places = Object.entries(adminCache.places || {}).map(([id, p]) => ({ ...p, _id: id }));
    const usersMap = adminCache.users || {};

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n' +
      ' xmlns:o="urn:schemas-microsoft-com:office:office"\n' +
      ' xmlns:x="urn:schemas-microsoft-com:office:excel"\n' +
      ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"\n' +
      ' xmlns:html="http://www.w3.org/TR/REC-html40">\n' +
      '<Worksheet ss:Name="دليل الأماكن"><Table>\n';

    // Header Row
    xml += '<Row><Cell><Data ss:Type="String">اسم المكان</Data></Cell><Cell><Data ss:Type="String">التصنيف</Data></Cell><Cell><Data ss:Type="String">المنطقة</Data></Cell><Cell><Data ss:Type="String">الهاتف</Data></Cell><Cell><Data ss:Type="String">الحالة</Data></Cell><Cell><Data ss:Type="String">موثق</Data></Cell></Row>\n';

    places.forEach(p => {
      xml += '<Row>' +
        '<Cell><Data ss:Type="String">' + escXml(p.name || '') + '</Data></Cell>' +
        '<Cell><Data ss:Type="String">' + escXml(p.categoryName || p.categoryId || '') + '</Data></Cell>' +
        '<Cell><Data ss:Type="String">' + escXml(p.area || '') + '</Data></Cell>' +
        '<Cell><Data ss:Type="String">' + escXml(p.phone || '') + '</Data></Cell>' +
        '<Cell><Data ss:Type="String">' + escXml(p.status || 'published') + '</Data></Cell>' +
        '<Cell><Data ss:Type="String">' + (p.isVerified ? 'نعم' : 'لا') + '</Data></Cell>' +
        '</Row>\n';
    });

    xml += '</Table></Worksheet></Workbook>';

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dalil_manzala_places_' + new Date().toISOString().split('T')[0] + '.xls';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('تم تصدير ملف الإكسيل بنجاح! 📊');
  } catch (err) {
    toast.error('فشل تصدير الإكسيل: ' + err.message);
  } finally {
    if (exportBtn) {
      exportBtn.classList.remove('loading');
      exportBtn.disabled = false;
    }
  }
}

function escXml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ─────────────────────────────────────────────
//  2.4. Products Moderation (المنتجات والمراجعة)
// ─────────────────────────────────────────────
async function renderAdminProducts($container) {
  if (!Array.isArray(adminCache.products)) {
    adminCache.products = await getAllProducts();
  }
  const products = adminCache.products || [];

  const totalProds = products.length;
  const pendingProds = products.filter(p => p.status === 'pending' || (!p.status && p.isApproved === false));
  const approvedProds = products.filter(p => p.status === 'approved' || p.isApproved === true || (!p.status && p.isApproved === undefined));
  const rejectedProds = products.filter(p => p.status === 'rejected');

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="dashboard-header__title">إدارة ومراجعة المنتجات (${totalProds})</h1>
          <div class="dashboard-header__subtitle">مراجعة منتجات الأنشطة الموثقة والموافقة عليها لمنع المنتجات المخالفة أو المحظورة</div>
        </div>
        <button class="btn btn-outline" id="btn-refresh-products" style="gap:6px">
          <span>🔄</span> تحديث القائمة
        </button>
      </div>

      <!-- Quick KPI Stats -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;margin-bottom:var(--space-5)">
        <div class="stat-card" style="background:var(--surface);padding:18px;border-radius:var(--radius-lg);border:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">إجمالي المنتجات</div>
          <div style="font-size:1.8rem;font-weight:800;color:var(--primary)">${totalProds}</div>
        </div>
        <div class="stat-card" style="background:var(--surface);padding:18px;border-radius:var(--radius-lg);border:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">قيد المراجعة والاعتماد ⏳</div>
          <div style="font-size:1.8rem;font-weight:800;color:#F59E0B">${pendingProds.length}</div>
        </div>
        <div class="stat-card" style="background:var(--surface);padding:18px;border-radius:var(--radius-lg);border:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">معتمدة ومفعلة ✓</div>
          <div style="font-size:1.8rem;font-weight:800;color:#10B981">${approvedProds.length}</div>
        </div>
        <div class="stat-card" style="background:var(--surface);padding:18px;border-radius:var(--radius-lg);border:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">منتجات مرفوضة ✕</div>
          <div style="font-size:1.8rem;font-weight:800;color:#EF4444">${rejectedProds.length}</div>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="filter-bar" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px;background:var(--surface);padding:12px 16px;border-radius:var(--radius-md);border:1px solid var(--border)">
        <div style="flex:1;min-width:220px">
          <input type="search" id="admin-products-search" class="form-input" placeholder="🔍 بحث باسم المنتج أو المكان أو التصنيف..." style="margin:0" />
        </div>
        <div style="min-width:180px">
          <select id="admin-products-status-filter" class="form-select" style="margin:0">
            <option value="">كل المنتجات</option>
            <option value="pending" ${pendingProds.length > 0 ? 'selected' : ''}>⏳ قيد المراجعة (${pendingProds.length})</option>
            <option value="approved">✓ المعتمدة (${approvedProds.length})</option>
            <option value="rejected">✕ المرفوضة (${rejectedProds.length})</option>
          </select>
        </div>
      </div>

      <!-- Products Table -->
      <div class="dashboard-table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th style="width:70px">الصورة</th>
              <th>المنتج</th>
              <th>المكان التابع له</th>
              <th>السعر</th>
              <th>الحالة</th>
              <th>تاريخ الإضافة</th>
              <th>إجراءات الإدارة</th>
            </tr>
          </thead>
          <tbody id="admin-products-tbody">
            ${renderAdminProductsTableRows(pendingProds.length > 0 ? pendingProds : products)}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const searchInput = document.getElementById('admin-products-search');
  const statusFilter = document.getElementById('admin-products-status-filter');
  const tbody = document.getElementById('admin-products-tbody');
  const refreshBtn = document.getElementById('btn-refresh-products');

  const applyFilters = () => {
    const q = (searchInput?.value || '').toLowerCase().trim();
    const st = statusFilter?.value || '';

    const filtered = products.filter(p => {
      const matchQ = !q || (p.name || '').toLowerCase().includes(q) || (p.placeName || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q);
      let matchSt = true;
      if (st === 'pending') matchSt = p.status === 'pending' || (!p.status && p.isApproved === false);
      else if (st === 'approved') matchSt = p.status === 'approved' || p.isApproved === true || (!p.status && p.isApproved === undefined);
      else if (st === 'rejected') matchSt = p.status === 'rejected';
      return matchQ && matchSt;
    });

    if (tbody) tbody.innerHTML = renderAdminProductsTableRows(filtered);
  };

  searchInput?.addEventListener('input', applyFilters);
  statusFilter?.addEventListener('change', applyFilters);

  refreshBtn?.addEventListener('click', async () => {
    adminCache.products = null;
    toast.info('جاري تحديث قائمة المنتجات...');
    await renderAdminProducts($container);
  });
}

function renderAdminProductsTableRows(products) {
  if (!products.length) {
    return '<tr><td colspan="7" class="text-center" style="padding:40px;color:var(--text-muted)">لا توجد منتجات مطابقة لهذا الفلتر</td></tr>';
  }

  return products.map(p => {
    const isPending = p.status === 'pending' || (!p.status && p.isApproved === false);
    const isApproved = p.status === 'approved' || p.isApproved === true || (!p.status && p.isApproved === undefined);
    const isRejected = p.status === 'rejected';

    let badge = '';
    if (isPending) {
      badge = '<span class="badge" style="background:#FEF3C7;color:#D97706;font-weight:700">⏳ قيد المراجعة</span>';
    } else if (isApproved) {
      badge = '<span class="badge badge--success">✓ معتمد ومفعل</span>';
    } else {
      badge = `<span class="badge badge--danger" title="${escAttr(p.rejectReason || '')}">✕ مرفوض</span>`;
    }

    const img = p.imageUrl || './icons/icon-192x192.png';

    return `
      <tr>
        <td>
          <img src="${escAttr(img)}" alt="${escAttr(p.name)}" style="width:48px;height:48px;object-fit:cover;border-radius:var(--radius-md);border:1px solid var(--border)" onerror="this.src='./icons/icon-192x192.png'" />
        </td>
        <td>
          <div style="font-weight:700">${escHtml(p.name)}</div>
          ${p.description ? `<div style="font-size:12px;color:var(--text-muted);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(p.description)}</div>` : ''}
          ${p.category ? `<span class="badge" style="font-size:10px;margin-top:4px">${escHtml(p.category)}</span>` : ''}
        </td>
        <td>
          <a href="${getPlaceUrl(p.placeSlug || p.placeId)}" target="_blank" style="font-weight:600;color:var(--primary);display:inline-flex;align-items:center;gap:4px">
            ${escHtml(p.placeName || 'المكان')} ${ICONS.eye}
          </a>
        </td>
        <td style="font-weight:700;color:var(--accent)">
          ${p.price ? `${p.price} ج.م` : 'غير محدد'}
          ${p.oldPrice ? `<span style="font-size:11px;color:var(--text-muted);text-decoration:line-through;margin-right:4px">${p.oldPrice} ج.م</span>` : ''}
        </td>
        <td>
          ${badge}
          ${isRejected && p.rejectReason ? `<div style="font-size:11px;color:var(--danger);margin-top:3px">${escHtml(p.rejectReason)}</div>` : ''}
        </td>
        <td style="font-size:12px;color:var(--text-muted)">
          ${p.createdAt ? formatDate(p.createdAt) : '—'}
        </td>
        <td>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button class="btn btn-xs btn-outline" style="background:#EFF6FF;color:#1D4ED8;border-color:#BFDBFE" onclick="adminViewProductAction('${escAttr(p.placeId)}', '${escAttr(p.id)}')" title="مشاهدة تفاصيل وصورة المنتج">
              ${ICONS.eye} مشاهدة
            </button>
            <button class="btn btn-xs btn-outline" style="background:#F0FDF4;color:#15803D;border-color:#BBF7D0" onclick="adminEditProductAction('${escAttr(p.placeId)}', '${escAttr(p.id)}')" title="تعديل بيانات وسعر وصورة المنتج">
              ${ICONS.edit} تعديل
            </button>
            ${!isApproved ? `
              <button class="btn btn-xs btn-success" onclick="adminApproveProductAction('${escAttr(p.placeId)}', '${escAttr(p.id)}')" title="الموافقة على المنتج وتفعيله في صفحة المكان">
                ✓ اعتماد
              </button>
            ` : ''}
            ${!isRejected ? `
              <button class="btn btn-xs btn-outline" style="color:#DC2626;border-color:#FCA5A5" onclick="adminRejectProductAction('${escAttr(p.placeId)}', '${escAttr(p.id)}', '${escAttr(p.name)}')" title="رفض المنتج وتحديد السبب">
                ✕ رفض
              </button>
            ` : ''}
            <button class="btn btn-xs btn-danger" onclick="adminDeleteProductAction('${escAttr(p.placeId)}', '${escAttr(p.id)}')" title="حذف المنتج نهائياً">
              ${ICONS.trash}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

if (typeof window !== 'undefined') {
  window.adminViewProductAction = async (placeId, productId) => {
    const products = Array.isArray(adminCache.products) ? adminCache.products : (await getAllProducts());
    const prod = products.find(p => p.id === productId && p.placeId === placeId) || (await dbGet(`places/${placeId}/products/${productId}`));
    
    if (!prod) {
      toast.error('لم يتم العثور على بيانات المنتج');
      return;
    }

    const modal = showModal({
      title: `🛍️ تفاصيل المنتج: ${escHtml(prod.name || '')}`,
      size: 'md',
      content: `
        <div style="display:flex;flex-direction:column;gap:14px;padding:4px">
          ${prod.imageUrl ? `
            <div style="width:100%;height:220px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border);background:var(--surface-2);display:flex;align-items:center;justify-content:center">
              <img src="${escAttr(prod.imageUrl)}" alt="${escAttr(prod.name)}" style="max-width:100%;max-height:100%;object-fit:contain" onerror="this.src='./icons/icon-192x192.png'" />
            </div>
          ` : ''}

          <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">
              <h3 style="margin:0;font-size:1.15rem;color:var(--text-primary)">${escHtml(prod.name)}</h3>
              <span class="badge ${prod.status === 'approved' || prod.isApproved === true ? 'badge--success' : (prod.status === 'rejected' ? 'badge--danger' : 'badge--warning')}">
                ${prod.status === 'approved' || prod.isApproved === true ? '✓ معتمد ومفعل' : (prod.status === 'rejected' ? '✕ مرفوض' : '⏳ قيد المراجعة')}
              </span>
            </div>

            <div style="font-size:13px;color:var(--text-secondary);line-height:1.6;margin-bottom:12px">
              ${escHtml(prod.description || 'لا يوجد وصف مضاف لهذا المنتج.')}
            </div>

            <div style="display:flex;align-items:center;gap:14px;padding-top:10px;border-top:1px dashed var(--border);flex-wrap:wrap">
              <div>
                <span style="font-size:12px;color:var(--text-muted)">السعر: </span>
                <strong style="font-size:1.25rem;color:var(--primary)">${prod.price || 0} ج.م</strong>
              </div>
              ${prod.oldPrice ? `
                <div>
                  <span style="font-size:12px;color:var(--text-muted)">السعر السابق: </span>
                  <span style="text-decoration:line-through;color:var(--text-muted);font-size:1.05rem">${prod.oldPrice} ج.م</span>
                </div>
              ` : ''}
              ${prod.category ? `
                <span class="badge" style="font-size:11px;background:var(--surface);border:1px solid var(--border)">🏷️ ${escHtml(prod.category)}</span>
              ` : ''}
            </div>
          </div>

          <div style="font-size:12px;color:var(--text-muted);display:flex;justify-content:space-between;padding:0 4px;flex-wrap:wrap;gap:6px">
            <span>🏪 تابع لمكان: <strong>${escHtml(prod.placeName || 'غير محدد')}</strong></span>
            <span>📅 تاريخ الإضافة: <strong>${prod.createdAt ? formatDate(prod.createdAt) : '—'}</strong></span>
          </div>
        </div>
      `,
      buttons: [
        {
          label: '✏️ تعديل هذا المنتج',
          type: 'primary',
          onClick: () => {
            modal.close();
            adminEditProductAction(placeId, productId);
          }
        },
        { label: 'إغلاق', type: 'ghost', closeOnClick: true }
      ]
    });
  };

  window.adminEditProductAction = async (placeId, productId) => {
    const products = Array.isArray(adminCache.products) ? adminCache.products : (await getAllProducts());
    const prod = products.find(p => p.id === productId && p.placeId === placeId) || (await dbGet(`places/${placeId}/products/${productId}`));
    
    if (!prod) {
      toast.error('لم يتم العثور على بيانات المنتج');
      return;
    }

    const modal = showModal({
      title: `✏️ تعديل المنتج: ${escHtml(prod.name || '')}`,
      size: 'md',
      content: `
        <form id="admin-edit-prod-form" onsubmit="return false">
          <div class="form-group">
            <label class="form-label">اسم المنتج <span class="required">*</span></label>
            <input type="text" id="aeprod-name" class="form-input" value="${escAttr(prod.name || '')}" required />
          </div>

          <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-group">
              <label class="form-label">السعر الحالي (ج.م) <span class="required">*</span></label>
              <input type="number" id="aeprod-price" class="form-input" value="${prod.price || ''}" required />
            </div>
            <div class="form-group">
              <label class="form-label">السعر القديم قبل الخصم</label>
              <input type="number" id="aeprod-oldPrice" class="form-input" value="${prod.oldPrice || ''}" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">تصنيف المنتج / القسم</label>
            <input type="text" id="aeprod-category" class="form-input" value="${escAttr(prod.category || '')}" placeholder="مثال: مشروبات ساخنة، ملابس شتوية..." />
          </div>

          <div class="form-group">
            <label class="form-label">رابط صورة المنتج (URL)</label>
            <input type="url" id="aeprod-imageUrl" class="form-input" value="${escAttr(prod.imageUrl || '')}" placeholder="https://..." style="direction:ltr" />
          </div>

          <div class="form-group">
            <label class="form-label">حالة المنتج</label>
            <select id="aeprod-status" class="form-select">
              <option value="approved" ${prod.status === 'approved' || prod.isApproved === true ? 'selected' : ''}>✓ معتمد ومفعل</option>
              <option value="pending" ${prod.status === 'pending' || (!prod.status && prod.isApproved === false) ? 'selected' : ''}>⏳ قيد المراجعة</option>
              <option value="rejected" ${prod.status === 'rejected' ? 'selected' : ''}>✕ مرفوض</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">وصف تفصيلي للمنتج</label>
            <textarea id="aeprod-description" class="form-textarea" rows="3">${escHtml(prod.description || '')}</textarea>
          </div>
        </form>
      `,
      buttons: [
        {
          label: '💾 حفظ تعديلات المنتج',
          type: 'primary',
          closeOnClick: false,
          onClick: async () => {
            const name = document.getElementById('aeprod-name')?.value.trim();
            const price = parseFloat(document.getElementById('aeprod-price')?.value);
            const oldPrice = parseFloat(document.getElementById('aeprod-oldPrice')?.value) || null;
            const category = document.getElementById('aeprod-category')?.value.trim() || '';
            const imageUrl = document.getElementById('aeprod-imageUrl')?.value.trim();
            const status = document.getElementById('aeprod-status')?.value || 'approved';
            const description = document.getElementById('aeprod-description')?.value.trim();

            if (!name || isNaN(price)) {
              toast.warning('يرجى كتابة اسم وسعر المنتج');
              return;
            }

            const updates = {
              name,
              price,
              oldPrice,
              category,
              imageUrl,
              status,
              isApproved: status === 'approved',
              description,
              updatedAt: serverTimestamp()
            };

            try {
              await dbUpdate(`places/${placeId}/products/${productId}`, updates);
              if (Array.isArray(adminCache.products)) {
                const pItem = adminCache.products.find(p => p.id === productId && p.placeId === placeId);
                if (pItem) Object.assign(pItem, updates);
              }
              toast.success('تم تحديث بيانات المنتج بنجاح ✨');
              modal.close();
              switchAdminSection('products', false);
            } catch (err) {
              toast.error('فشل تحديث المنتج: ' + err.message);
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });
  };

  window.adminApproveProductAction = async (placeId, productId) => {
    try {
      await adminApproveProduct(placeId, productId);
      toast.success('تمت الموافقة على المنتج وتفعيله بنجاح! ⭐');
      adminCache.products = null;
      await renderAdminProducts(document.getElementById('admin-main-area'));
    } catch (err) {
      toast.error(err.message || 'فشلت الموافقة على المنتج');
    }
  };

  window.adminRejectProductAction = (placeId, productId, productName) => {
    const modal = showModal({
      title: `✕ رفض المنتج: ${escHtml(productName)}`,
      size: 'md',
      content: `
        <form id="form-reject-product" style="display:flex;flex-direction:column;gap:12px" onsubmit="return false">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">سبب الرفض <span class="required">*</span></label>
            <select id="reject-prod-preset" class="form-select" onchange="document.getElementById('reject-prod-reason').value = this.value">
              <option value="منتج غير مصرح به أو مخالف للسياسات">منتج غير مصرح به أو مخالف للسياسات</option>
              <option value="صورة المنتج غير لائقة أو غير واضحة">صورة المنتج غير لائقة أو غير واضحة</option>
              <option value="بيانات أو سعر المنتج غير دقيقة">بيانات أو سعر المنتج غير دقيقة</option>
              <option value="منتج مكرر">منتج مكرر</option>
            </select>
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">توضيح إضافي للمالك</label>
            <textarea id="reject-prod-reason" class="form-textarea" rows="3">منتج غير مصرح به أو مخالف للسياسات</textarea>
          </div>
        </form>
      `,
      buttons: [
        {
          label: '✕ تأكيد الرفض',
          type: 'danger',
          closeOnClick: false,
          onClick: async () => {
            const reason = document.getElementById('reject-prod-reason')?.value.trim();
            try {
              await adminRejectProduct(placeId, productId, reason);
              toast.warning('تم رفض المنتج وتحديث حالته');
              modal.close();
              adminCache.products = null;
              await renderAdminProducts(document.getElementById('admin-main-area'));
            } catch (err) {
              toast.error(err.message || 'فشل رفض المنتج');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });
  };

  window.adminDeleteProductAction = async (placeId, productId) => {
    const ok = await showConfirm({
      title: 'حذف المنتج',
      message: 'هل أنت متأكد من حذف هذا المنتج نهائياً؟',
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء'
    });
    if (ok) {
      try {
        await adminDeleteProduct(placeId, productId);
        toast.success('تم حذف المنتج بنجاح');
        adminCache.products = null;
        await renderAdminProducts(document.getElementById('admin-main-area'));
      } catch (err) {
        toast.error(err.message || 'فشل حذف المنتج');
      }
    }
  };
}

// ─────────────────────────────────────────────
//  2.5. Reviews Management (التقييمات والمراجعات)
// ─────────────────────────────────────────────
async function renderAdminReviews($container) {
  if (!adminCache.reviews || !adminCache.places || !adminCache.users) {
    const [revs, pls, usrs] = await Promise.all([
      getAllReviews(),
      adminCache.places || loadAdminPlacesMap(),
      adminCache.users || getAllUsersTurso()
    ]);
    adminCache.reviews = revs || [];
    adminCache.places = pls || {};
    adminCache.users = usrs || {};
  }

  const allReviews = adminCache.reviews || [];
  const placesList = Object.entries(adminCache.places || {}).map(([id, p]) => ({ id, ...p }));
  const usersList = Object.entries(adminCache.users || {}).map(([uid, u]) => ({ uid, ...u }));
  const totalReviews = allReviews.length;
  const fiveStarReviews = allReviews.filter(r => Number(r.rating) === 5).length;
  const reportedReviews = allReviews.filter(r => r.isReported);
  const avgOverall = totalReviews > 0 ? (allReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / totalReviews).toFixed(1) : '5.0';

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px">
        <div>
          <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:800;display:flex;align-items:center;gap:8px">
            <span>⭐</span>
            <span>إدارة التقييمات والمراجعات</span>
            <span class="badge" style="background:#F5A623;color:#0B1E30;font-size:13px;font-weight:800;padding:2px 10px;border-radius:9999px">${totalReviews}</span>
          </h1>
          <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">التحكم في تقييمات الأماكن، إضافة مراجعات العملاء، ومراجعة البلاغات فورياً</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button class="btn btn-secondary" id="btn-admin-bulk-reviews" style="background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.15);border-radius:var(--radius-full);gap:6px">
            <span>📦</span> إضافة مراجعات مجمعة
          </button>
          <button class="btn btn-primary" id="btn-admin-add-review" style="background:#F5A623;color:#0B1E30;font-weight:800;border:none;border-radius:var(--radius-full);gap:6px">
            <span>➕</span> إضافة تقييم باسم عميل
          </button>
        </div>
      </div>

      <!-- Executive Stats Cards -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;margin-bottom:20px">
        <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,0.1)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:4px">إجمالي التقييمات</div>
          <div style="font-size:1.8rem;font-weight:800;color:#0284C7">${totalReviews}</div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,0.1)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:4px">تقييمات 5 نجوم ★</div>
          <div style="font-size:1.8rem;font-weight:800;color:#F5A623">${fiveStarReviews}</div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,0.1)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:4px">متوسط التقييم العام</div>
          <div style="font-size:1.8rem;font-weight:800;color:#10B981">${avgOverall} ★</div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1px solid ${reportedReviews.length > 0 ? 'rgba(239,68,68,0.4)' : 'rgba(255,255,255,0.1)'}">
          <div style="font-size:12px;color:${reportedReviews.length > 0 ? '#EF4444' : 'rgba(255,255,255,0.6)'};margin-bottom:4px">بلاغات مسيئة 🚩</div>
          <div style="font-size:1.8rem;font-weight:800;color:${reportedReviews.length > 0 ? '#EF4444' : 'rgba(255,255,255,0.6)'}">${reportedReviews.length}</div>
        </div>
      </div>

      <!-- Filter Bar -->
      <div class="filter-bar" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px;background:#0F273D;padding:14px 16px;border-radius:14px;border:1px solid rgba(255,255,255,0.1)">
        <div style="flex:1;min-width:200px">
          <input type="text" id="admin-reviews-search" class="form-input" placeholder="🔍 بحث باسم المكان أو العميل أو نص المراجعة..." style="margin:0;background:rgba(255,255,255,0.06);border-color:rgba(255,255,255,0.15);color:#fff" />
        </div>
        <div style="min-width:160px">
          <select id="admin-reviews-filter-place" class="form-select" style="margin:0;background:#0B1E30;border-color:rgba(255,255,255,0.15);color:#fff">
            <option value="">كل الأماكن</option>
            ${placesList.map(p => `<option value="${escAttr(p.id)}">${escHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div style="min-width:160px">
          <select id="admin-reviews-filter-stars" class="form-select" style="margin:0;background:#0B1E30;border-color:rgba(255,255,255,0.15);color:#fff">
            <option value="">كل التقييمات</option>
            <option value="reported" ${reportedReviews.length > 0 ? 'selected' : ''}>🚩 التعليقات المُبلّغ عنها (${reportedReviews.length})</option>
            <option value="positive">إيجابي (3 - 5 نجوم) 👍</option>
            <option value="negative">سلبي (1 - 2 نجوم) 👎</option>
            <option value="5">5 نجوم ★★★★★</option>
            <option value="4">4 نجوم ★★★★☆</option>
            <option value="3">3 نجوم ★★★☆☆</option>
            <option value="2">نجمتان ★★☆☆☆</option>
            <option value="1">نجمة واحدة ★☆☆☆☆</option>
          </select>
        </div>
      </div>

      <!-- Bulk Actions Toolbar -->
      <div id="admin-reviews-bulk-bar" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;background:rgba(245,166,35,0.08);border:1px solid rgba(245,166,35,0.2);padding:10px 16px;border-radius:12px">
        <div style="display:flex;align-items:center;gap:10px">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:#fff;cursor:pointer;margin:0">
            <input type="checkbox" id="admin-reviews-select-all" style="width:16px;height:16px;cursor:pointer" />
            <span>تحديد الكل</span>
          </label>
          <span id="admin-reviews-selected-count" style="font-size:12px;color:#F5A623;font-weight:700">0 محدد</span>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-danger" id="btn-delete-selected-reviews" style="font-size:12px;padding:5px 14px;border-radius:8px;display:none;font-weight:700">
            <span>🗑️</span> حذف المحدد (<span id="btn-delete-count">0</span>)
          </button>
          <button type="button" class="btn btn-sm btn-danger" id="btn-delete-place-all-reviews" style="font-size:12px;padding:5px 14px;border-radius:8px;display:none;font-weight:700;background:#DC2626;border-color:#DC2626">
            <span>💥</span> حذف كل تعليقات هذا المكان (<span id="btn-delete-place-count">0</span>)
          </button>
          <button type="button" class="btn btn-sm" id="btn-delete-filtered-negative" style="font-size:12px;padding:5px 14px;border-radius:8px;color:#EF4444;border:1px solid rgba(239,68,68,0.3);background:rgba(239,68,68,0.08)">
            <span>⚠️</span> حذف كل السلبي (1-2 نجوم)
          </button>
          <button type="button" class="btn btn-sm" id="btn-delete-all-filtered" style="font-size:12px;padding:5px 14px;border-radius:8px;color:#fff;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06)">
            <span>🧹</span> حذف المعروض حالياً
          </button>
        </div>
      </div>

      <!-- Reviews Table with Smooth Paginated Render -->
      <div class="dashboard-table-wrapper" style="background:#0F273D;border-radius:14px;border:1px solid rgba(255,255,255,0.1);overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%">
        <table class="dashboard-table" style="width:100%;min-width:860px;border-collapse:collapse">
          <thead>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.7);font-size:12.5px">
              <th style="width:40px;text-align:center;padding:12px">
                <input type="checkbox" id="admin-reviews-th-select-all" style="cursor:pointer;width:15px;height:15px" />
              </th>
              <th style="padding:12px">المكان</th>
              <th style="padding:12px">العميل / المستخدم</th>
              <th style="padding:12px">التقييم</th>
              <th style="padding:12px">نص المراجعة</th>
              <th style="padding:12px">التاريخ</th>
              <th style="text-align:center;padding:12px">الإجراءات</th>
            </tr>
          </thead>
          <tbody id="admin-reviews-table-body">
            <!-- Rendered smoothly by chunks -->
          </tbody>
        </table>

        <!-- Load More Pagination Button -->
        <div id="admin-reviews-load-more-wrap" style="padding:14px;text-align:center;border-top:1px solid rgba(255,255,255,0.08);display:none">
          <button type="button" id="btn-admin-reviews-load-more" class="btn btn-secondary btn-sm" style="border-radius:8px;font-weight:700;padding:8px 24px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.15)">
            تحميل المزيد من التقييمات ↓
          </button>
        </div>
      </div>
    </div>
  `;

  let currentFilteredReviews = [];
  let displayedCount = 0;
  const PAGE_CHUNK = 30;

  function updateBulkSelectionUI() {
    const checkedBoxes = document.querySelectorAll('.admin-review-checkbox:checked');
    const count = checkedBoxes.length;
    const selectedCountEl = document.getElementById('admin-reviews-selected-count');
    const deleteBtn = document.getElementById('btn-delete-selected-reviews');
    const deleteCountSpan = document.getElementById('btn-delete-count');
    const masterSelect = document.getElementById('admin-reviews-select-all');
    const thSelect = document.getElementById('admin-reviews-th-select-all');

    if (selectedCountEl) selectedCountEl.textContent = `${count} محدد`;
    if (deleteCountSpan) deleteCountSpan.textContent = count;
    if (deleteBtn) deleteBtn.style.display = count > 0 ? 'inline-flex' : 'none';

    const allBoxes = document.querySelectorAll('.admin-review-checkbox');
    const isAllChecked = allBoxes.length > 0 && count === allBoxes.length;
    if (masterSelect) masterSelect.checked = isAllChecked;
    if (thSelect) thSelect.checked = isAllChecked;
  }

  function renderRowHTML(r) {
    const rStars = Math.min(5, Math.max(1, parseInt(r.rating, 10) || 5));
    const placeObj = adminCache.places?.[r.placeId];
    const placeSlug = placeObj?.slug || r.placeSlug || r.placeId;
    const isReported = Boolean(r.isReported);

    return `
      <tr style="${isReported ? 'background:rgba(239,68,68,0.12)' : 'border-bottom:1px solid rgba(255,255,255,0.05)'}">
        <td style="text-align:center;padding:10px">
          <input type="checkbox" class="admin-review-checkbox" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" style="cursor:pointer;width:15px;height:15px" />
        </td>
        <td style="padding:10px">
          <div style="font-weight:700;color:#38BDF8;display:flex;align-items:center;gap:6px">
            <span>📍</span>
            <a href="${getPlaceUrl(placeSlug)}" target="_blank" style="color:#38BDF8;text-decoration:none">
              ${escHtml(r.placeName || placeObj?.name || 'مكان غير معروف')}
            </a>
          </div>
        </td>
        <td style="padding:10px">
          <div style="display:flex;align-items:center;gap:8px">
            <div style="width:30px;height:30px;border-radius:50%;overflow:hidden;background:rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#F5A623;flex-shrink:0">
              ${r.userPhoto ? `<img src="${escAttr(r.userPhoto)}" style="width:100%;height:100%;object-fit:cover" />` : (r.userName?.charAt(0) || '👤')}
            </div>
            <div>
              <div style="font-weight:700;font-size:13px;color:#fff">${escHtml(r.userName || 'مستخدم')}</div>
              ${r.isAdminGenerated ? `<span class="badge" style="font-size:9.5px;padding:1px 6px;border-radius:4px;background:rgba(245,166,35,0.2);color:#F5A623;font-weight:700">إداري</span>` : ''}
            </div>
          </div>
        </td>
        <td style="padding:10px">
          <div style="color:#F5A623;font-size:14px;letter-spacing:1px;white-space:nowrap">
            ${'★'.repeat(rStars)}${'☆'.repeat(5 - rStars)}
            <span style="color:rgba(255,255,255,0.5);font-size:11px;margin-right:3px">(${rStars}/5)</span>
          </div>
        </td>
        <td style="max-width:320px;padding:10px">
          <div style="font-size:13px;line-height:1.5;color:#E2E8F0" title="${escAttr(r.comment)}">
            ${escHtml(r.comment || '—')}
          </div>
          ${isReported ? `
            <div style="font-size:11px;color:#EF4444;font-weight:700;margin-top:4px;display:flex;align-items:center;gap:4px">
              <span>🚩</span>
              <span>بلاغ: ${escHtml(r.lastReportReason || 'محتوى غير لائق')} (من ${escHtml(r.lastReporterName || 'مستخدم')})</span>
            </div>
          ` : ''}
          ${(r.isReviewedByAdmin && (r.adminReviewStatus === 'approved_compliant' || r.adminReviewNote)) ? `
            <div style="font-size:11px;color:#10B981;margin-top:3px;font-weight:700">
              🛡️ تم التحقق وتأكيد التزامه بالسياسة
            </div>
          ` : ''}
        </td>
        <td style="font-size:12px;color:rgba(255,255,255,0.6);white-space:nowrap;padding:10px">
          ${formatDate(r.createdAt || Date.now())}
        </td>
        <td style="text-align:center;white-space:nowrap;padding:10px">
          <div style="display:inline-flex;gap:4px;flex-wrap:wrap">
            ${isReported ? `
              <button class="btn btn-xs btn-approve-reported-review" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" style="background:#10B981;color:#fff;border:none;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700" title="تأكيد سلامة التعليق">
                🛡️ سليم
              </button>
            ` : ''}
            <button class="btn btn-xs btn-edit-review-admin" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" style="background:rgba(255,255,255,0.1);color:#fff;border:none;border-radius:6px;padding:4px 8px" title="تعديل التقييم">
              ${ICONS.edit}
            </button>
            <button class="btn btn-xs btn-delete-review-admin" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" style="background:rgba(239,68,68,0.2);color:#EF4444;border:none;border-radius:6px;padding:4px 8px" title="حذف التقييم">
              ${ICONS.trash}
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  function bindRowEvents(container) {
    container.querySelectorAll('.admin-review-checkbox').forEach(cb => {
      cb.addEventListener('change', updateBulkSelectionUI);
    });

    container.querySelectorAll('.btn-approve-reported-review').forEach(btn => {
      btn.addEventListener('click', async () => {
        const pId = btn.getAttribute('data-pid');
        const rId = btn.getAttribute('data-rid');
        try {
          await adminApproveReportedReview(pId, rId);
          toast.success('تمت مراجعة التعليق وتأكيد التزامه بالسياسة بنجاح 🛡️');
          adminCache.reviews = null;
          await renderAdminReviews($container);
        } catch (err) {
          toast.error(err.message || 'فشلت العملية');
        }
      });
    });

    container.querySelectorAll('.btn-edit-review-admin').forEach(btn => {
      btn.addEventListener('click', () => {
        const pId = btn.getAttribute('data-pid');
        const rId = btn.getAttribute('data-rid');
        const rev = allReviews.find(x => x.id === rId && x.placeId === pId);
        if (rev) openAdminEditReviewModal(rev);
      });
    });

    container.querySelectorAll('.btn-delete-review-admin').forEach(btn => {
      btn.addEventListener('click', async () => {
        const pId = btn.getAttribute('data-pid');
        const rId = btn.getAttribute('data-rid');
        const ok = await showConfirm({
          title: 'حذف التقييم',
          message: 'هل أنت متأكد من رغبتك في حذف هذا التقييم نهائياً؟',
          confirmText: 'نعم، حذف',
          cancelText: 'إلغاء'
        });
        if (ok) {
          try {
            await adminDeleteReview(pId, rId);
            toast.success('تم حذف التقييم بنجاح');
            adminCache.reviews = null;
            await renderAdminReviews($container);
          } catch (err) {
            toast.error(err.message || 'فشل حذف التقييم');
          }
        }
      });
    });
  }

  function renderReviewsRows(isAppend = false) {
    const searchVal = (document.getElementById('admin-reviews-search')?.value || '').trim().toLowerCase();
    const placeFilter = document.getElementById('admin-reviews-filter-place')?.value || '';
    const starsFilter = document.getElementById('admin-reviews-filter-stars')?.value || '';

    if (!isAppend) {
      displayedCount = 0;
      currentFilteredReviews = allReviews.filter(r => {
        if (placeFilter && r.placeId !== placeFilter) return false;
        
        const numStars = Number(r.rating) || 5;
        if (starsFilter === 'reported') {
          if (!r.isReported) return false;
        } else if (starsFilter === 'positive') {
          if (numStars < 3) return false;
        } else if (starsFilter === 'negative') {
          if (numStars > 2) return false;
        } else if (starsFilter && String(r.rating) !== starsFilter) {
          return false;
        }
        if (searchVal) {
          const placeName = (r.placeName || '').toLowerCase();
          const userName = (r.userName || '').toLowerCase();
          const comment = (r.comment || '').toLowerCase();
          if (!placeName.includes(searchVal) && !userName.includes(searchVal) && !comment.includes(searchVal)) {
            return false;
          }
        }
        return true;
      });
    }

    const tbody = document.getElementById('admin-reviews-table-body');
    const loadMoreWrap = document.getElementById('admin-reviews-load-more-wrap');
    if (!tbody) return;

    if (currentFilteredReviews.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center" style="padding:2.5rem;color:rgba(255,255,255,0.5)">
            لا توجد تقييمات مطابقة للبحث
          </td>
        </tr>
      `;
      if (loadMoreWrap) loadMoreWrap.style.display = 'none';
      updateBulkSelectionUI();
      return;
    }

    const nextBatch = currentFilteredReviews.slice(displayedCount, displayedCount + PAGE_CHUNK);
    displayedCount += nextBatch.length;

    const htmlChunk = nextBatch.map(renderRowHTML).join('');

    if (isAppend) {
      tbody.insertAdjacentHTML('beforeend', htmlChunk);
    } else {
      tbody.innerHTML = htmlChunk;
    }

    bindRowEvents(tbody);
    updateBulkSelectionUI();

    // Update place-specific bulk delete button visibility and count
    const placeBtn = document.getElementById('btn-delete-place-all-reviews');
    const placeCountSpan = document.getElementById('btn-delete-place-count');
    if (placeBtn && placeCountSpan) {
      if (placeFilter) {
        const placeReviewsTotal = allReviews.filter(r => r.placeId === placeFilter);
        placeCountSpan.textContent = placeReviewsTotal.length;
        placeBtn.style.display = placeReviewsTotal.length > 0 ? 'inline-flex' : 'none';
      } else {
        placeBtn.style.display = 'none';
      }
    }

    if (loadMoreWrap) {
      loadMoreWrap.style.display = displayedCount < currentFilteredReviews.length ? 'block' : 'none';
    }
  }

  // Initial Instant Render
  renderReviewsRows(false);

  // Load More Button Click
  document.getElementById('btn-admin-reviews-load-more')?.addEventListener('click', () => {
    renderReviewsRows(true);
  });

  // Debounced Search & Filters
  let _revFilterTimer = null;
  const triggerFilteredRender = () => {
    if (_revFilterTimer) clearTimeout(_revFilterTimer);
    _revFilterTimer = setTimeout(() => renderReviewsRows(false), 150);
  };

  document.getElementById('admin-reviews-search')?.addEventListener('input', triggerFilteredRender);
  document.getElementById('admin-reviews-filter-place')?.addEventListener('change', triggerFilteredRender);
  document.getElementById('admin-reviews-filter-stars')?.addEventListener('change', triggerFilteredRender);

  // Bulk Master Selection (select all currently displayed checkboxes)
  const handleSelectAll = (checked) => {
    document.querySelectorAll('.admin-review-checkbox').forEach(cb => {
      cb.checked = checked;
    });
    updateBulkSelectionUI();
  };

  document.getElementById('admin-reviews-select-all')?.addEventListener('change', (e) => handleSelectAll(e.target.checked));
  document.getElementById('admin-reviews-th-select-all')?.addEventListener('change', (e) => handleSelectAll(e.target.checked));

  // 1. Bulk Delete Checked Reviews
  document.getElementById('btn-delete-selected-reviews')?.addEventListener('click', async () => {
    const checked = Array.from(document.querySelectorAll('.admin-review-checkbox:checked'));
    if (checked.length === 0) return;
    const ok = await showConfirm({
      title: 'حذف التقييمات المحددة',
      message: `هل أنت متأكد من رغبتك في حذف ${checked.length} تقييم محدد؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmText: 'نعم، حذف الكل',
      cancelText: 'إلغاء'
    });
    if (ok) {
      try {
        const reviewsToDelete = checked.map(cb => ({
          placeId: cb.getAttribute('data-pid'),
          id: cb.getAttribute('data-rid')
        }));
        await adminBulkDeleteReviews(reviewsToDelete);
        toast.success(`تم حذف ${checked.length} تقييم بنجاح`);
        adminCache.reviews = null;
        await renderAdminReviews($container);
      } catch (err) {
        toast.error('حدث خطأ أثناء الحذف');
      }
    }
  });

  // 2. Bulk Delete All Reviews for the Selected Place
  document.getElementById('btn-delete-place-all-reviews')?.addEventListener('click', async () => {
    const placeFilter = document.getElementById('admin-reviews-filter-place')?.value;
    if (!placeFilter) return;

    const placeObj = adminCache.places?.[placeFilter];
    const placeName = placeObj?.name || 'المكان المحدد';
    const placeReviews = allReviews.filter(r => r.placeId === placeFilter);

    if (placeReviews.length === 0) {
      toast.info('لا توجد تعليقات لهذا المكان لحذفها');
      return;
    }

    const ok = await showConfirm({
      title: 'حذف كل تعليقات هذا المكان',
      message: `تحذير: هل أنت متأكد تماماً من حذف جميع تعليقات (${placeName}) بالكامل بعدد (${placeReviews.length}) تعليق ومراجعة؟\n\nسيتم حذفها من قاعدة البيانات وتحديث تقييم المكان فوراً.`,
      confirmText: 'نعم، احذف كل تعليقات المكان',
      cancelText: 'إلغاء'
    });

    if (ok) {
      try {
        await adminBulkDeleteReviews(placeReviews);
        toast.success(`تم حذف جميع تعليقات (${placeName}) بنجاح (${placeReviews.length} تعليق)`);
        adminCache.reviews = null;
        await renderAdminReviews($container);
      } catch (err) {
        toast.error('حدث خطأ أثناء حذف تعليقات المكان');
      }
    }
  });

  // 3. Bulk Delete Filtered Negative Reviews (1-2 Stars)
  document.getElementById('btn-delete-filtered-negative')?.addEventListener('click', async () => {
    const negativeReviews = currentFilteredReviews.filter(r => (Number(r.rating) || 5) <= 2);
    if (negativeReviews.length === 0) {
      toast.info('لا توجد تقييمات سلبية (1-2 نجوم) ضمن النتائج المعروضة حالياً');
      return;
    }

    const ok = await showConfirm({
      title: 'حذف التقييمات السلبية',
      message: `هل أنت متأكد من حذف (${negativeReviews.length}) تقييم سلبي (1-2 نجوم) من النتائج المعروضة حالياً؟`,
      confirmText: 'نعم، حذف السلبي',
      cancelText: 'إلغاء'
    });

    if (ok) {
      try {
        await adminBulkDeleteReviews(negativeReviews);
        toast.success(`تم حذف ${negativeReviews.length} تقييم سلبي بنجاح`);
        adminCache.reviews = null;
        await renderAdminReviews($container);
      } catch (err) {
        toast.error('حدث خطأ أثناء حذف التقييمات السلبية');
      }
    }
  });

  // 4. Bulk Delete All Currently Displayed/Filtered Reviews
  document.getElementById('btn-delete-all-filtered')?.addEventListener('click', async () => {
    if (currentFilteredReviews.length === 0) {
      toast.info('لا توجد مراجعات معروضة حالياً لحذفها');
      return;
    }

    const ok = await showConfirm({
      title: 'حذف المراجعات المعروضة بالكامل',
      message: `تحذير: هل أنت متأكد من رغبتك في حذف جميع المراجعات المطابقة للفلاتر المعروضة حالياً بعدد (${currentFilteredReviews.length}) مراجعة؟`,
      confirmText: 'نعم، حذف المعروض بالكامل',
      cancelText: 'إلغاء'
    });

    if (ok) {
      try {
        await adminBulkDeleteReviews(currentFilteredReviews);
        toast.success(`تم حذف ${currentFilteredReviews.length} مراجعة بنجاح`);
        adminCache.reviews = null;
        await renderAdminReviews($container);
      } catch (err) {
        toast.error('حدث خطأ أثناء الحذف الشامل');
      }
    }
  });

  document.getElementById('btn-admin-bulk-reviews')?.addEventListener('click', () => openAdminBulkReviewsModal(placesList, async () => {
    adminCache.reviews = null;
    await renderAdminReviews($container);
  }));
  document.getElementById('btn-admin-add-review')?.addEventListener('click', () => openAdminAddReviewModal(placesList, usersList, async () => {
    adminCache.reviews = null;
    await renderAdminReviews($container);
  }));
}


  function openAdminEditReviewModal(rev) {
    let editStars = Number(rev.rating) || 5;

    const modal = showModal({
      title: '✏️ تعديل التقييم والمراجعة',
      size: 'md',
      content: `
        <form id="form-admin-edit-rev" style="display:flex;flex-direction:column;gap:14px">
          <div>
            <strong>المكان:</strong> ${escHtml(rev.placeName || 'المكان')}
          </div>
          <div>
            <strong>العميل:</strong> ${escHtml(rev.userName || 'مستخدم')}
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">التقييم بالنجوم</label>
            <select id="edit-rev-stars" class="form-select">
              <option value="5" ${editStars === 5 ? 'selected' : ''}>5 نجوم ★★★★★ (ممتاز جداً)</option>
              <option value="4" ${editStars === 4 ? 'selected' : ''}>4 نجوم ★★★★☆ (جيد جداً)</option>
              <option value="3" ${editStars === 3 ? 'selected' : ''}>3 نجوم ★★★☆☆ (متوسط)</option>
              <option value="2" ${editStars === 2 ? 'selected' : ''}>نجمتان ★★☆☆☆ (ضعيف)</option>
              <option value="1" ${editStars === 1 ? 'selected' : ''}>نجمة واحدة ★☆☆☆☆ (سيء)</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">نص المراجعة والتقييم <span class="required">*</span></label>
            <textarea id="edit-rev-comment" class="form-textarea" rows="4" maxlength="500" required>${escHtml(rev.comment || '')}</textarea>
          </div>
        </form>
      `,
      buttons: [
        {
          label: '💾 حفظ التعديل',
          type: 'primary',
          closeOnClick: false,
          onClick: async () => {
            const comment = document.getElementById('edit-rev-comment')?.value.trim();
            const rating = parseInt(document.getElementById('edit-rev-stars')?.value, 10) || 5;
            if (!comment) {
              toast.warning('يرجى كتابة نص المراجعة');
              return;
            }
            try {
              await adminUpdateReview(rev.placeId, rev.id, { rating, comment });
              toast.success('تم تحديث التقييم بنجاح');
              modal.close();
              adminCache.reviews = null;
              await renderAdminReviews($container);
            } catch (err) {
              toast.error(err.message || 'فشل التحديث');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });
  }

  function openAdminAddReviewModal(places, users, onSuccess) {
    const modal = showModal({
      title: '⭐ إضافة تقييم باسم عميل إلى مكان',
      size: 'md',
      content: `
        <form id="form-admin-add-rev" style="display:flex;flex-direction:column;gap:14px">
          
          <!-- Place Selector with Live Search -->
          <div class="form-group" style="margin:0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
              <label class="form-label" style="margin:0;font-weight:700">اختر المكان المطلوب <span class="required">*</span></label>
              <span id="add-rev-place-match-count" style="font-size:11px;color:var(--text-muted)">${places.length} مكان متاح</span>
            </div>
            <div style="position:relative;margin-bottom:6px">
              <input 
                type="search" 
                id="add-rev-place-search" 
                class="form-input" 
                placeholder="🔍 اكتب اسم المحل أو النشاط للبحث السريع..." 
                autocomplete="off" 
                style="padding-right:32px;font-size:12.5px"
              />
              <span style="position:absolute;right:10px;top:50%;transform:translateY(-50%);font-size:14px;pointer-events:none">🔎</span>
            </div>
            <select id="add-rev-place" class="form-select" required style="border-radius:10px;font-weight:600">
              <option value="">-- اختر المكان من القائمة (${places.length} مكان) --</option>
              ${places.map(p => `
                <option value="${escAttr(p.id)}" data-slug="${escAttr(p.slug || '')}" data-name="${escAttr(p.name)}" data-cat="${escAttr(p.categoryName || p.categoryId || '')}" data-area="${escAttr(p.area || 'المنزلة')}" data-phone="${escAttr(p.phone || '')}" data-img="${escAttr(p.coverImageUrl || p.logoUrl || '')}">
                  ${escHtml(p.name)} (${escHtml(p.categoryName || p.categoryId || 'عام')} - ${escHtml(p.area || 'المنزلة')}) ${p.phone ? '📞 ' + escHtml(p.phone) : ''}
                </option>
              `).join('')}
            </select>

            <!-- Preview Card -->
            <div id="add-rev-place-preview-card" style="display:none;margin-top:8px;padding:8px 12px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;align-items:center;gap:10px">
              <div class="place-preview-img" style="width:36px;height:36px;border-radius:6px;background:var(--primary-alpha);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;font-size:16px">
                🏢
              </div>
              <div style="flex:1;min-width:0">
                <div class="place-preview-name" style="font-weight:700;font-size:13px;color:var(--text-primary)" class="truncate">اسم المكان</div>
                <div class="place-preview-meta" style="font-size:11px;color:var(--text-muted)" class="truncate">التصنيف والمنطقة</div>
              </div>
              <span class="chip chip--success" style="font-size:10px;padding:2px 6px">تم الاختيار ✓</span>
            </div>
          </div>

          <!-- User Mode -->
          <div class="form-group" style="margin:0">
            <label class="form-label">نوع العميل / صاحب التقييم <span class="required">*</span></label>
            <select id="add-rev-user-type" class="form-select">
              <option value="registered">اختيار من المستخدمين المسجلين بالمنصة</option>
              <option value="custom">كتابة اسم عميل مخصص يدوياً</option>
            </select>
          </div>

          <!-- Registered Users Dropdown -->
          <div class="form-group" id="group-registered-user" style="margin:0">
            <label class="form-label">المستخدم المسجل</label>
            <select id="add-rev-registered-user" class="form-select">
              ${users.map(u => `<option value="${escAttr(u.uid)}" data-name="${escAttr(u.name || u.displayName || '')}" data-photo="${escAttr(u.photoURL || '')}">${escHtml(u.name || u.email || 'مستخدم')}</option>`).join('')}
            </select>
          </div>

          <!-- Custom User Name Input (Hidden by default) -->
          <div class="form-group" id="group-custom-user" style="margin:0;display:none">
            <label class="form-label">اسم العميل المخصص</label>
            <input type="text" id="add-rev-custom-name" class="form-input" placeholder="مثال: أحمد محمود" />
          </div>

          <!-- Rating -->
          <div class="form-group" style="margin:0">
            <label class="form-label">عدد النجوم <span class="required">*</span></label>
            <select id="add-rev-stars" class="form-select">
              <option value="5" selected>5 نجوم ★★★★★ (ممتاز جداً)</option>
              <option value="4">4 نجوم ★★★★☆ (جيد جداً)</option>
              <option value="3">3 نجوم ★★★☆☆ (متوسط)</option>
              <option value="2">نجمتان ★★☆☆☆ (ضعيف)</option>
              <option value="1">نجمة واحدة ★☆☆☆☆ (سيء)</option>
            </select>
          </div>

          <!-- Comment -->
          <div class="form-group" style="margin:0">
            <label class="form-label">نص التقييم والمراجعة <span class="required">*</span></label>
            <textarea id="add-rev-comment" class="form-textarea" rows="4" maxlength="500" placeholder="اكتب نص التقييم ورأي العميل بالتفصيل..." required></textarea>
          </div>

        </form>
      `,
      buttons: [
        {
          label: '🚀 إضافة التقييم',
          type: 'primary',
          closeOnClick: false,
          onClick: async () => {
            const placeSelect = document.getElementById('add-rev-place');
            const placeId = placeSelect?.value;
            const placeOption = placeSelect?.options[placeSelect.selectedIndex];
            const placeName = placeOption?.textContent?.trim() || '';
            const placeSlug = placeOption?.getAttribute('data-slug') || '';

            if (!placeId) {
              toast.warning('يرجى اختيار المكان');
              return;
            }

            const userType = document.getElementById('add-rev-user-type')?.value;
            let userId = `admin_gen_${Date.now()}`;
            let userName = 'عميل موثوق';
            let userPhoto = '';

            if (userType === 'registered') {
              const regSelect = document.getElementById('add-rev-registered-user');
              const regOption = regSelect?.options[regSelect.selectedIndex];
              userId = regSelect?.value || userId;
              userName = regOption?.getAttribute('data-name') || regOption?.textContent || 'مستخدم مسجل';
              userPhoto = regOption?.getAttribute('data-photo') || '';
            } else {
              const customName = document.getElementById('add-rev-custom-name')?.value.trim();
              if (customName) userName = customName;
            }

            const rating = parseInt(document.getElementById('add-rev-stars')?.value, 10) || 5;
            const comment = document.getElementById('add-rev-comment')?.value.trim();

            if (!comment) {
              toast.warning('يرجى كتابة نص التقييم');
              return;
            }

            try {
              await adminAddReview({
                placeId,
                placeName,
                placeSlug,
                userId,
                userName,
                userPhoto,
                rating,
                comment
              });
              toast.success('تمت إضافة التقييم بنجاح ⭐');
              modal.close();
              if (onSuccess) onSuccess();
            } catch (err) {
              toast.error(err.message || 'فشل إضافة التقييم');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });

    // Live search filter for add-rev-place
    setupPlaceLiveSearch({
      searchInputId: 'add-rev-place-search',
      selectElementId: 'add-rev-place',
      matchCountId: 'add-rev-place-match-count',
      previewCardId: 'add-rev-place-preview-card',
      totalCount: places.length
    });

    // Toggle custom/registered user fields
    document.getElementById('add-rev-user-type')?.addEventListener('change', (e) => {
      const isCustom = e.target.value === 'custom';
      const regGroup = document.getElementById('group-registered-user');
      const customGroup = document.getElementById('group-custom-user');
      if (regGroup) regGroup.style.display = isCustom ? 'none' : 'block';
      if (customGroup) customGroup.style.display = isCustom ? 'block' : 'none';
    });
  }

  function openAdminBulkReviewsModal(places, onSuccess, preselectedPlaceId = null) {
    let currentParsed = [];

    const modal = showModal({
      title: '📦 إضافة وتوليد تقييمات مجمعة (Bulk Reviews Generator up to 5,000)',
      size: 'lg',
      content: `
        <div style="display:flex;flex-direction:column;gap:14px">
          
          <!-- Place Selector with Live Search -->
          <div class="form-group" style="margin:0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
              <label class="form-label" style="margin:0;font-weight:700">اختر المكان المطلوب إضافة التقييمات عليه <span class="required">*</span></label>
              <span id="bulk-place-match-count" style="font-size:11px;color:var(--text-muted)">${places.length} مكان متاح</span>
            </div>
            <div style="position:relative;margin-bottom:6px">
              <input 
                type="search" 
                id="bulk-rev-place-search" 
                class="form-input" 
                placeholder="🔍 اكتب اسم المحل أو النشاط للبحث السريع..." 
                autocomplete="off" 
                style="padding-right:32px;font-size:12.5px"
              />
              <span style="position:absolute;right:10px;top:50%;transform:translateY(-50%);font-size:14px;pointer-events:none">🔎</span>
            </div>
            <select id="bulk-rev-place" class="form-select" required style="border-radius:10px;font-weight:600">
              <option value="">-- اختر المكان من القائمة (${places.length} مكان) --</option>
              ${places.map(p => {
                const pid = String(p.id || p._id || '');
                const isSelected = preselectedPlaceId
                  ? (pid === String(preselectedPlaceId))
                  : (p.slug === HAMMAD_PLACE_SLUG || p.name?.includes('محمد حماد'));
                return `
                  <option value="${escAttr(pid)}" ${isSelected ? 'selected' : ''} data-name="${escAttr(p.name)}" data-slug="${escAttr(p.slug || '')}" data-cat="${escAttr(p.categoryName || p.categoryId || '')}" data-area="${escAttr(p.area || 'المنزلة')}" data-phone="${escAttr(p.phone || '')}" data-img="${escAttr(p.coverImageUrl || p.logoUrl || '')}">
                    ${escHtml(p.name)} ${isSelected && p.name?.includes('محمد حماد') && !preselectedPlaceId ? '⭐ (مهندس محمد حماد)' : `(${escHtml(p.categoryName || p.categoryId || 'عام')} - ${escHtml(p.area || 'المنزلة')})`} ${p.phone ? '📞 ' + escHtml(p.phone) : ''}
                  </option>
                `;
              }).join('')}
            </select>

            <!-- Preview Card -->
            <div id="bulk-rev-place-preview-card" style="display:none;margin-top:8px;padding:8px 12px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;align-items:center;gap:10px">
              <div class="place-preview-img" style="width:36px;height:36px;border-radius:6px;background:var(--primary-alpha);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;font-size:16px">
                🏢
              </div>
              <div style="flex:1;min-width:0">
                <div class="place-preview-name" style="font-weight:700;font-size:13px;color:var(--text-primary)" class="truncate">اسم المكان</div>
                <div class="place-preview-meta" style="font-size:11px;color:var(--text-muted)" class="truncate">التصنيف والمنطقة</div>
              </div>
              <span class="chip chip--primary" style="font-size:10px;padding:2px 6px">المكان المختار ✓</span>
            </div>
          </div>

          <!-- Mega Generator Controls Box -->
          <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border);display:flex;flex-direction:column;gap:10px">
            <div style="font-weight:700;font-size:13px;color:var(--primary);display:flex;align-items:center;gap:6px">
              <span>⚡</span> أداة توليد التعليقات التلقائية بالذكاء الاصطناعي (حتى 5000 تقييم مصري فريد)
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px">
              <!-- Specialty input -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:12px">تخصص أو نشاط المكان <span class="required">*</span></label>
                <input type="text" id="gen-rev-specialty" class="form-input" placeholder="مثال: برمجة وذكاء اصطناعي، عيادة أسنان، مطعم، محل ملابس..." value="برمجة ومواقع وذكاء اصطناعي" style="font-size:12px;padding:6px 10px" />
              </div>

              <!-- Count selector -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:12px">عدد التقييمات المطلوب</label>
                <select id="gen-rev-count" class="form-select" style="font-size:12.5px;padding:6px 10px">
                  <option value="50">50 تقييم</option>
                  <option value="100">100 تقييم</option>
                  <option value="250">250 تقييم</option>
                  <option value="500">500 تقييم</option>
                  <option value="1000">1,000 تقييم</option>
                  <option value="2500">2,500 تقييم</option>
                  <option value="5000">5,000 تقييم (الحد الأقصى)</option>
                  <option value="custom">رقم مخصص...</option>
                </select>
                <input type="number" id="gen-rev-custom-count" class="form-input" placeholder="اكتب العدد (1 - 5000)" min="1" max="5000" style="display:none;margin-top:6px;font-size:12px;padding:6px" />
              </div>

              <!-- Star Rating Range selector with Positive / Negative filter -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:12px">نوع التقييم بالنجوم</label>
                <select id="gen-rev-stars" class="form-select" style="font-size:12.5px;padding:6px 10px">
                  <option value="positive" selected>إيجابي — من 3 إلى 5 نجوم (الأكثر طلباً) 👍</option>
                  <option value="negative">سلبي — من 1 إلى 2 نجوم 👎</option>
                  <option value="4-5">ممتاز جداً — 4 إلى 5 نجوم ★★★★★</option>
                  <option value="5">5 نجوم فقط ★★★★★</option>
                  <option value="3-4">متوسط إلى جيد — 3 إلى 4 نجوم ★★★★☆</option>
                  <option value="2-4">منوع — 2 إلى 4 نجوم ★★★☆☆</option>
                  <option value="1-2">ضعيف وسلبي — 1 إلى 2 نجوم ★☆☆☆☆</option>
                  <option value="all">تشكيلة طبيعية شاملة (1 - 5 نجوم)</option>
                </select>
              </div>

              <!-- Gender selector -->
              <div class="form-group" style="margin:0">
                <label class="form-label" style="font-size:12px">جنس المعلقين 👥</label>
                <select id="gen-rev-gender" class="form-select" style="font-size:12.5px;padding:6px 10px">
                  <option value="mixed" selected>مختلط — رجال وبنات معاً (افتراضي)</option>
                  <option value="male">رجال فقط 👨</option>
                  <option value="female">بنات فقط 👩 (مناسب للكوافير والبيوتي)</option>
                </select>
              </div>
            </div>

            <!-- Action Buttons -->
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px">
              <button type="button" class="btn btn-sm btn-primary" id="btn-run-synthetic-generator" style="font-size:12px;padding:6px 14px;border-radius:var(--radius-full);gap:6px">
                <span>✨</span> توليد التقييمات باسم وتخصص المكان فوراً
              </button>
              <button type="button" class="btn btn-sm btn-outline" id="btn-load-hammad-50" style="font-size:12px;padding:6px 14px;border-radius:var(--radius-full);background:var(--surface)">
                <span>⭐</span> تعبئة الـ 50 تقييم الأصلية لمهندس محمد حماد
              </button>
            </div>
          </div>

          <!-- Bulk Textarea -->
          <div class="form-group" style="margin:0">
            <label class="form-label" style="display:flex;justify-content:space-between;align-items:center">
              <span>نص وجدول التقييمات <span class="required">*</span></span>
              <span id="bulk-counter-label" style="font-size:11.5px;color:var(--primary);font-weight:700">0 تقييم مستخرج</span>
            </label>
            <textarea 
              id="bulk-rev-raw-text" 
              class="form-textarea" 
              rows="7" 
              placeholder="| # | اسم العميل | التقييم | نص التقييم |&#10;| 1 | أحمد محمود | ⭐⭐⭐⭐⭐ | تعامل ممتاز جدًا ورائع |&#10;| 2 | Mohamed Hassan | 5 | شغل احترافي وممتاز |" 
              style="font-family:monospace;font-size:12px;direction:rtl"
              required></textarea>
          </div>

          <!-- Live Preview Container -->
          <div id="bulk-preview-wrapper" style="display:none;border:1px solid var(--border);border-radius:var(--radius-md);overflow:hidden;background:var(--surface)">
            <div style="background:var(--surface-2);padding:8px 12px;font-size:12px;font-weight:700;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border)">
              <span>معاينة البيانات المستخرجة:</span>
              <span id="bulk-valid-count" style="color:var(--success)">0 صالح للإضافة</span>
            </div>
            <div style="max-height:180px;overflow-y:auto;font-size:12px">
              <table class="dashboard-table" style="margin:0">
                <thead>
                  <tr>
                    <th style="padding:6px 10px">#</th>
                    <th style="padding:6px 10px">الاسم</th>
                    <th style="padding:6px 10px">النجوم</th>
                    <th style="padding:6px 10px">نص التقييم</th>
                  </tr>
                </thead>
                <tbody id="bulk-preview-tbody"></tbody>
              </table>
            </div>
          </div>

          <div style="font-size:11.5px;color:var(--text-muted);line-height:1.5;background:rgba(245,166,35,0.08);padding:8px 12px;border-radius:var(--radius-sm)">
            🔒 <strong>قاعدة عدم التكرار والأمان:</strong> سيقوم النظام تلقائياً بفحص كل اسم والتأكد من عدم تكراره نهائياً، ويتم الحفظ بنظام الدفعات المجزأة (Chunks) لضمان سرعة واستقرار الحفظ حتى 5000 تقييم دون أي أخطاء مسار.
          </div>

        </div>
      `,
      buttons: [
        {
          label: '🚀 فحص وإضافة التقييمات فوراً',
          type: 'primary',
          closeOnClick: false,
          onClick: async () => {
            const placeId = document.getElementById('bulk-rev-place')?.value;
            if (!placeId) {
              toast.warning('يرجى اختيار المكان أولاً');
              return;
            }

            const rawText = document.getElementById('bulk-rev-raw-text')?.value || '';
            const items = parseBulkReviews(rawText);

            if (!items.length) {
              toast.warning('لم يتم استخراج أي تقييم صالح. استخدم زر التوليد التلقائي أو الصق جدول التقييمات.');
              return;
            }

            try {
              toast.info(`جاري حفظ ${items.length} تقييم بنظام الدفعات السريعة...`);
              const res = await adminBulkAddReviews(placeId, items, (curr, total, count) => {
                toast.info(`جاري رفع الدفعة ${curr} من ${total} (${count} تقييم)...`);
              });

              if (res.addedCount > 0) {
                toast.success(`تمت إضافة ${res.addedCount} تقييم بنجاح! ⭐`);
              }
              if (res.skippedCount > 0) {
                toast.warning(`تم تخطي ${res.skippedCount} اسم مكرر لمنع التكرار على نفس المكان.`);
              }

              adminCache.places = null;
              adminCache.reviews = null;
              modal.close();
              if (onSuccess) onSuccess();
            } catch (err) {
              toast.error(err.message || 'فشل استيراد التقييمات');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });

    const textarea = document.getElementById('bulk-rev-raw-text');
    const counterLabel = document.getElementById('bulk-counter-label');
    const previewWrapper = document.getElementById('bulk-preview-wrapper');
    const previewTbody = document.getElementById('bulk-preview-tbody');
    const validCountEl = document.getElementById('bulk-valid-count');

    function updateLivePreview() {
      const text = textarea?.value || '';
      currentParsed = parseBulkReviews(text);

      if (counterLabel) {
        counterLabel.textContent = `${currentParsed.length} تقييم مستخرج`;
      }

      if (currentParsed.length > 0) {
        if (previewWrapper) previewWrapper.style.display = 'block';
        if (validCountEl) validCountEl.textContent = `${currentParsed.length} تقييم صالح`;
        if (previewTbody) {
          // Preview first 100 for fast UI performance
          const previewSlice = currentParsed.slice(0, 100);
          previewTbody.innerHTML = previewSlice.map((item, idx) => `
            <tr>
              <td style="padding:6px 10px;color:var(--text-muted)">${idx + 1}</td>
              <td style="padding:6px 10px;font-weight:700;white-space:nowrap">${escHtml(item.name)}</td>
              <td style="padding:6px 10px;color:#F59E0B;white-space:nowrap">${'★'.repeat(item.rating)} (${item.rating})</td>
              <td style="padding:6px 10px;color:var(--text-primary);max-width:250px" class="truncate">${escHtml(item.comment)}</td>
            </tr>
          `).join('') + (currentParsed.length > 100 ? `<tr><td colspan="4" style="text-align:center;padding:8px;color:var(--text-muted)">... وغيرها ${currentParsed.length - 100} تقييم جاهز للإضافة</td></tr>` : '');
        }
      } else {
        if (previewWrapper) previewWrapper.style.display = 'none';
      }
    }

    textarea?.addEventListener('input', updateLivePreview);

    // Custom count toggle
    document.getElementById('gen-rev-count')?.addEventListener('change', (e) => {
      const customInput = document.getElementById('gen-rev-custom-count');
      if (customInput) {
        customInput.style.display = e.target.value === 'custom' ? 'block' : 'none';
      }
    });

    // Live Search Filter for Bulk Review Place Dropdown
    setupPlaceLiveSearch({
      searchInputId: 'bulk-rev-place-search',
      selectElementId: 'bulk-rev-place',
      matchCountId: 'bulk-place-match-count',
      previewCardId: 'bulk-rev-place-preview-card',
      totalCount: places.length,
      onSelectCallback: (selectedId) => {
        const targetPlace = places.find(p => String(p.id || p._id || '') === String(selectedId));
        const specInput = document.getElementById('gen-rev-specialty');
        if (targetPlace && specInput) {
          specInput.value = targetPlace.categoryName || targetPlace.category || targetPlace.description || targetPlace.name || 'الخدمات والنشاط';
        }
      }
    });

    if (preselectedPlaceId) {
      const targetPlace = places.find(p => String(p.id || p._id || '') === String(preselectedPlaceId));
      const specInput = document.getElementById('gen-rev-specialty');
      if (targetPlace && specInput) {
        specInput.value = targetPlace.categoryName || targetPlace.category || targetPlace.description || targetPlace.name || 'الخدمات والنشاط';
      }
      const selectEl = document.getElementById('bulk-rev-place');
      if (selectEl) {
        selectEl.value = String(preselectedPlaceId);
        selectEl.dispatchEvent(new Event('change'));
      }
    }

    // Run Generator
    document.getElementById('btn-run-synthetic-generator')?.addEventListener('click', () => {
      const countSelect = document.getElementById('gen-rev-count')?.value;
      let count = parseInt(countSelect, 10) || 50;
      if (countSelect === 'custom') {
        count = parseInt(document.getElementById('gen-rev-custom-count')?.value, 10) || 50;
      }
      count = Math.min(5000, Math.max(1, count));

      const starRange = document.getElementById('gen-rev-stars')?.value || 'positive';
      const specialty = document.getElementById('gen-rev-specialty')?.value || '';
      const gender = document.getElementById('gen-rev-gender')?.value || 'mixed';
      const placeSelect = document.getElementById('bulk-rev-place');
      const placeName = placeSelect?.options[placeSelect.selectedIndex]?.textContent || '';

      const genderLabel = gender === 'male' ? ' (رجال فقط 👨)' : gender === 'female' ? ' (بنات فقط 👩)' : ' (مختلط)';
      toast.info(`جاري توليد ${count} تقييم فريد في مجال (${specialty || 'النشاط'})${genderLabel}...`);
      const generated = generateSyntheticReviews({ count, starRange, specialty, placeName, gender });

      const formattedTable = [
        '| # | اسم العميل | التقييم | نص التقييم |',
        '|---|---|---|---|',
        ...generated.map((t, idx) => `| ${idx + 1} | ${t.name} | ${'⭐'.repeat(t.rating)} | ${t.comment} |`)
      ].join('\n');

      if (textarea) {
        textarea.value = formattedTable;
        updateLivePreview();
        toast.success(`تم توليد ${generated.length} تقييم فريد بتخصص (${specialty})${genderLabel} ✨`);
      }
    });

    // Load Hammad 50 Reviews
    document.getElementById('btn-load-hammad-50')?.addEventListener('click', () => {
      const formattedTable = [
        '| # | اسم العميل | التقييم | نص التقييم |',
        '|---|---|---|---|',
        ...HAMMAD_TESTIMONIALS.map((t, idx) => `| ${idx + 1} | ${t.name} | ⭐⭐⭐⭐⭐ | ${t.comment} |`)
      ].join('\n');

      if (textarea) {
        textarea.value = formattedTable;
        updateLivePreview();
        toast.info('تم تحميل جدول الـ 50 تقييم الأصلية بنجاح! جاهز للإضافة ⚡');
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.openAdminBulkReviewsModal = openAdminBulkReviewsModal;
  }

let _adminVerificationFilter = 'all';

window.filterAdminVerifications = (filter) => {
  _adminVerificationFilter = filter;
  const $main = document.getElementById('admin-content') || document.querySelector('.admin-main') || document.getElementById('admin-sec-verification');
  if ($main) renderAdminVerification($main, filter);
};

window.openAdminPhotoLightbox = (photoUrl, title) => {
  showModal({
    title: `📸 صورة الورقة المعلقة في المحل: ${title || ''}`,
    size: 'lg',
    content: `
      <div style="text-align:center;padding:12px 6px;">
        <div style="max-height:75vh;overflow:auto;display:flex;align-items:center;justify-content:center;background:#0f172a;border-radius:12px;padding:8px;">
          <img src="${photoUrl}" style="max-width:100%;max-height:70vh;object-fit:contain;border-radius:8px;" alt="${title || 'صورة الملصق'}" />
        </div>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:14px;flex-wrap:wrap;">
          <a href="${photoUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">
            🔍 فتح الصورة بالحجم الأصلي
          </a>
          <a href="${photoUrl}" download="poster-${encodeURIComponent(title || 'shop')}.jpg" class="btn btn-sm btn-outline">
            📥 تحميل الصورة
          </a>
        </div>
      </div>
    `
  });
};

// ─────────────────────────────────────────────
//  3. Verification Requests
// ─────────────────────────────────────────────
async function renderAdminVerification($container, filter = _adminVerificationFilter) {
  if (!adminCache.verificationRequests) {
    adminCache.verificationRequests = (await getVerificationRequestsTurso()) || {};
  }
  if (!adminCache.places) {
    adminCache.places = await loadAdminPlacesMap();
  }

  const allReqs = Object.entries(adminCache.verificationRequests || {}).map(([id, r]) => {
    const isFreeOffer = r.ownerId === 'free_offer' || (r.notes && r.notes.includes('طلب توثيق مجاني ببوستر الدليل'));
    const photoMatch = r.notes ? r.notes.match(/صورة الورقة داخل المحل:\s*(https?:\/\/[^\s\n]+|data:image\/[^\s\n]+)/) : null;
    const photoUrl = photoMatch ? photoMatch[1] : (r.photoUrl || '');
    const locationMatch = r.notes ? r.notes.match(/مكان تعليق الورقة:\s*([^\n]+)/) : null;
    const flyerLocation = locationMatch ? locationMatch[1].trim() : '';
    const addressMatch = r.notes ? r.notes.match(/عنوان المحل:\s*([^\n]+)/) : null;
    const address = addressMatch ? addressMatch[1].trim() : '';
    const waMatch = r.notes ? r.notes.match(/واتساب:\s*([^\n]+)/) : null;
    const whatsapp = waMatch ? waMatch[1].trim() : '';

    return {
      ...r,
      id,
      isFreeOffer,
      photoUrl,
      flyerLocation,
      address,
      whatsapp
    };
  }).sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));

  const totalCount = allReqs.length;
  const freeCount = allReqs.filter(r => r.isFreeOffer).length;
  const pendingCount = allReqs.filter(r => r.status === 'pending').length;
  const approvedCount = allReqs.filter(r => r.status === 'approved').length;

  let reqs = allReqs;
  if (filter === 'free') reqs = allReqs.filter(r => r.isFreeOffer);
  else if (filter === 'pending') reqs = allReqs.filter(r => r.status === 'pending');
  else if (filter === 'approved') reqs = allReqs.filter(r => r.status === 'approved');
  else if (filter === 'rejected') reqs = allReqs.filter(r => r.status === 'rejected');

  $container.innerHTML = `
    <div class="admin-fade-in" id="admin-sec-verification">
      <div class="dashboard-header">
        <div>
          <h1 class="dashboard-header__title">طلبات التوثيق ومراجعات البوستر (${totalCount})</h1>
          <div class="dashboard-header__subtitle">مراجعة واعتماد طلبات توثيق الأنشطة التجارية وتدقيق صور البوستر المعلق في المحلات</div>
        </div>
      </div>

      <!-- Quick Filter Pills -->
      <div style="display:flex;gap:8px;margin-bottom:1.5rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline'}" onclick="window.filterAdminVerifications('all')">
          كل الطلبات (${totalCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'free' ? 'btn-success' : 'btn-outline'}" style="${filter === 'free' ? 'background:#10B981;border-color:#10B981;color:#fff' : 'color:#10B981;border-color:#10B981'}" onclick="window.filterAdminVerifications('free')">
          🎁 عروض البوستر المجاني (${freeCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'pending' ? 'btn-warning' : 'btn-outline'}" onclick="window.filterAdminVerifications('pending')">
          ⏳ قيد المراجعة (${pendingCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'approved' ? 'btn-primary' : 'btn-outline'}" onclick="window.filterAdminVerifications('approved')">
          ✓ المعتمدة (${approvedCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'rejected' ? 'btn-danger' : 'btn-outline'}" onclick="window.filterAdminVerifications('rejected')">
          ✕ المرفوضة (${totalCount - pendingCount - approvedCount})
        </button>
      </div>

      <div class="dashboard-table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th>المكان والنوع</th>
              <th>صاحب المحل / التواصل</th>
              <th>صورة البوستر المعلق</th>
              <th>العنوان وموقع الورقة</th>
              <th>تاريخ الطلب</th>
              <th>الحالة</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${reqs.length === 0 ? '<tr><td colspan="7" class="text-center" style="padding:2rem;">لا توجد طلبات مطابقة لهذا الفلتر</td></tr>' : reqs.map(r => {
              const waNum = (r.whatsapp || r.phone || '').replace(/\D/g, '');
              const fullWa = waNum.startsWith('0') ? '2' + waNum : waNum;
              const waText = encodeURIComponent(`السلام عليكم ورحمة الله، بخصوص طلب توثيق محل (${r.placeName}) في دليل المنزلة والمطرية الرقمي...`);

              return `
              <tr>
                <td>
                  <strong>${escHtml(r.placeName)}</strong>
                  <div>
                    ${r.isFreeOffer 
                      ? '<span class="badge" style="background:#10B981;color:#fff;font-weight:700;margin-top:4px;display:inline-flex;align-items:center;gap:3px">🎁 بوستر مجاني</span>'
                      : '<span class="badge" style="background:#1B4F72;color:#fff;font-weight:600;margin-top:4px;display:inline-block">🛡️ طلب عادي</span>'}
                  </div>
                </td>
                <td>
                  <div style="font-weight:800">${escHtml(r.ownerName || r.ownerEmail || '—')}</div>
                  ${r.phone ? '<div style="margin-top:3px;direction:ltr;text-align:right;font-size:12px;color:var(--text-muted)">📞 '+escHtml(r.phone)+'</div>' : ''}
                  ${r.whatsapp ? '<div style="margin-top:2px;direction:ltr;text-align:right;font-size:11px;color:#10B981">💬 واتساب: '+escHtml(r.whatsapp)+'</div>' : ''}
                </td>
                <td>
                  ${r.photoUrl ? `
                    <div style="display:flex;align-items:center;gap:6px">
                      <img src="${escAttr(r.photoUrl)}" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:2px solid #10B981;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.15)" onclick="window.openAdminPhotoLightbox('${escAttr(r.photoUrl)}', '${escAttr(r.placeName)}')" title="اضغط لتكبير الصورة" />
                      <button type="button" class="btn btn-xs btn-outline" style="padding:4px 6px;font-size:11px" onclick="window.openAdminPhotoLightbox('${escAttr(r.photoUrl)}', '${escAttr(r.placeName)}')">
                        🔍 معاينة
                      </button>
                    </div>
                  ` : '<span class="text-muted" style="font-size:12px;">بدون صورة</span>'}
                </td>
                <td>
                  ${r.flyerLocation ? '<div style="font-size:12px;font-weight:700;color:var(--text-primary)">📌 '+escHtml(r.flyerLocation)+'</div>' : ''}
                  ${r.address ? '<div style="font-size:11px;color:var(--text-muted);margin-top:2px">🏠 '+escHtml(r.address)+'</div>' : ''}
                  ${r.notes && !r.notes.startsWith('[طلب توثيق مجاني') ? '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+escAttr(r.notes)+'">📝 '+escHtml(r.notes)+'</div>' : ''}
                </td>
                <td>
                  <div style="font-size:12px;">${formatDate(r.requestedAt)}</div>
                  ${r.verifiedUntil ? '<div style="font-size:11px;color:#10B981;margin-top:2px;">حتى '+formatDate(r.verifiedUntil)+'</div>' : ''}
                </td>
                <td>
                  <span class="badge ${r.status === 'approved' ? 'badge--published' : (r.status === 'rejected' ? 'badge--rejected' : 'badge--pending')}">
                    ${r.status === 'approved' ? 'معتمد ✓' : (r.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة')}
                  </span>
                </td>
                <td>
                  ${r.status === 'pending' ? `
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button class="btn btn-xs btn-success" onclick="approveVerification('${escAttr(r.id)}', '${escAttr(r.placeId)}')">
                        ${ICONS.check} اعتماد
                      </button>
                      ${waNum ? '<a class="btn btn-xs btn-outline" style="color:#10B981;border-color:#10B981;" target="_blank" rel="noopener noreferrer" href="https://wa.me/'+fullWa+'?text='+waText+'">💬 WhatsApp</a>' : ''}
                      <button class="btn btn-xs btn-danger" onclick="rejectVerification('${escAttr(r.id)}', '${escAttr(r.placeId)}')">
                        ${ICONS.x} رفض
                      </button>
                    </div>
                  ` : `
                    <div style="display:flex;gap:6px;align-items:center;">
                      ${waNum ? '<a class="btn btn-xs btn-outline" style="font-size:11px" target="_blank" rel="noopener noreferrer" href="https://wa.me/'+fullWa+'?text='+waText+'">💬 مراسلة</a>' : ''}
                      <span style="color:var(--text-muted);font-size:.8rem">مكتمل</span>
                    </div>
                  `}
                </td>
              </tr>
            `;}).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────
//  3.5. Data Quality Reports & Phone Suggestions
// ─────────────────────────────────────────────
let _adminReportsFilter = 'all';

window.filterAdminReports = function(f) {
  _adminReportsFilter = f;
  const $main = document.getElementById('admin-main-area');
  if ($main) renderAdminReports($main, f);
};

window.approvePhoneReport = async function(reportId, suggestedPhone) {
  const ok = await showConfirm({
    title: 'تأكيد قبول الرقم المقترح',
    message: `هل أنت متأكد من قبول الرقم (${suggestedPhone}) واعتماده كرقم هاتف لهذا المكان؟\nسيتم تحديث بيانات المكان وظهور الرقم لجميع الزوار فوراً في الدليل.`,
    confirmText: 'نعم، قبول وإضافة للمكان',
    cancelText: 'إلغاء'
  });
  if (!ok) return;

  try {
    toast.info('جاري اعتماد الرقم وتحديث بيانات المكان...');
    const res = await actOnPhoneReport({ reportId, action: 'approve', phone: suggestedPhone });
    toast.success(res.message || 'تم قبول الرقم وتحديث المكان بنجاح! 🎉');
    adminCache.phoneReports = null;
    adminCache.places = null;
    const $main = document.getElementById('admin-main-area');
    if ($main) renderAdminReports($main, _adminReportsFilter);
  } catch (err) {
    toast.error(err.message || 'تعذر اعتماد الرقم');
  }
};

window.rejectPhoneReport = async function(reportId) {
  const ok = await showConfirm({
    title: 'رفض الاقتراح',
    message: 'هل أنت متأكد من رفض هذا الاقتراح؟ لن يتم تعديل بيانات المكان.',
    confirmText: 'نعم، رفض',
    cancelText: 'تراجع'
  });
  if (!ok) return;

  try {
    await actOnPhoneReport({ reportId, action: 'reject' });
    toast.info('تم رفض الاقتراح');
    adminCache.phoneReports = null;
    const $main = document.getElementById('admin-main-area');
    if ($main) renderAdminReports($main, _adminReportsFilter);
  } catch (err) {
    toast.error(err.message || 'تعذر رفض الاقتراح');
  }
};

window.deletePhoneReport = async function(reportId) {
  const ok = await showConfirm({
    title: 'حذف السجل',
    message: 'هل تريد حذف هذا السجل نهائياً؟',
    confirmText: 'نعم، حذف',
    cancelText: 'إلغاء'
  });
  if (!ok) return;

  try {
    await actOnPhoneReport({ reportId, action: 'delete' });
    toast.success('تم حذف السجل بنجاح');
    adminCache.phoneReports = null;
    const $main = document.getElementById('admin-main-area');
    if ($main) renderAdminReports($main, _adminReportsFilter);
  } catch (err) {
    toast.error(err.message || 'تعذر حذف السجل');
  }
};

async function renderAdminReports($container, filter = _adminReportsFilter) {
  if (!adminCache.phoneReports) {
    adminCache.phoneReports = await getAdminPhoneReports({ status: 'all' }).catch(() => []);
  }

  const allReports = (adminCache.phoneReports || []).map(r => {
    let suggestedPhone = '';
    let note = '';
    if (r.details) {
      try {
        const parsed = JSON.parse(r.details);
        suggestedPhone = parsed.suggestedPhone || parsed.phone || '';
        note = parsed.note || '';
      } catch (_) {
        const m = String(r.details).match(/رقم مقترح:\s*([0-9\+]{7,15})/);
        if (m) suggestedPhone = m[1];
        const nMatch = String(r.details).match(/ملاحظة:\s*([^|]+)/);
        if (nMatch) note = nMatch[1].trim();
      }
    }
    return {
      ...r,
      suggestedPhone,
      note
    };
  }).sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  const totalCount = allReports.length;
  const pendingCount = allReports.filter(r => r.status === 'new' || r.status === 'pending').length;
  const approvedCount = allReports.filter(r => r.status === 'approved').length;
  const rejectedCount = allReports.filter(r => r.status === 'rejected').length;

  let reports = allReports;
  if (filter === 'pending') reports = allReports.filter(r => r.status === 'new' || r.status === 'pending');
  else if (filter === 'approved') reports = allReports.filter(r => r.status === 'approved');
  else if (filter === 'rejected') reports = allReports.filter(r => r.status === 'rejected');

  $container.innerHTML = `
    <div class="admin-fade-in" id="admin-sec-reports">
      <div class="dashboard-header">
        <div>
          <h1 class="dashboard-header__title">تحديثات واقتراحات أرقام الأماكن (${totalCount})</h1>
          <div class="dashboard-header__subtitle">مراجعة اقتراحات أرقام الهواتف المقدمة من زوار الدليل للأماكن التي لا تملك رقم تواصل، مع إمكانية اعتمادها وإضافتها للمكان بضغطة زر</div>
        </div>
      </div>

      <!-- Filter Pills -->
      <div style="display:flex;gap:8px;margin-bottom:1.5rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline'}" onclick="window.filterAdminReports('all')">
          كل السجلات (${totalCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'pending' ? 'btn-warning' : 'btn-outline'}" onclick="window.filterAdminReports('pending')">
          ⏳ بانتظار الاعتماد (${pendingCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'approved' ? 'btn-primary' : 'btn-outline'}" style="${filter === 'approved' ? 'background:#10B981;border-color:#10B981;color:#fff' : 'color:#10B981;border-color:#10B981'}" onclick="window.filterAdminReports('approved')">
          ✓ المعتمدة والمضافة (${approvedCount})
        </button>
        <button type="button" class="btn btn-sm ${filter === 'rejected' ? 'btn-danger' : 'btn-outline'}" onclick="window.filterAdminReports('rejected')">
          ✕ المرفوضة (${rejectedCount})
        </button>
      </div>

      <div class="dashboard-table-wrapper" style="background:#0F2B48;border-radius:14px;border:1px solid rgba(255,255,255,0.12);overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%;box-shadow:0 8px 24px rgba(0,0,0,0.2)">
        <table class="dashboard-table" style="color:#FFFFFF;width:100%;min-width:880px;border-collapse:collapse">
          <thead>
            <tr>
              <th>المكان</th>
              <th>الرقم المقترح</th>
              <th>الرقم الحالي للمكان</th>
              <th>مقدم الاقتراح وملاحظته</th>
              <th>تاريخ الإرسال</th>
              <th>الحالة</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${reports.length === 0 ? '<tr><td colspan="7" class="text-center" style="padding:3rem 1rem;color:#94A3B8;">لا توجد اقتراحات أو بلاغات مطابقة لهذا الفلتر</td></tr>' : reports.map(r => {
              const isPending = r.status === 'new' || r.status === 'pending';
              const cleanSugg = (r.suggestedPhone || '').replace(/[^0-9+]/g, '');
              const placeUrl = r.place_slug ? `/place.html?slug=${encodeURIComponent(r.place_slug)}` : `/place.html?id=${encodeURIComponent(r.place_id)}`;

              return `
                <tr>
                  <td>
                    <a href="${escAttr(placeUrl)}" target="_blank" style="color:#38BDF8;font-weight:900;text-decoration:none;display:inline-flex;align-items:center;gap:6px" title="فتح صفحة المكان في نافذة جديدة للتأكد">
                      <span>📍</span>
                      <span>${escHtml(r.place_name || r.place_id)}</span>
                    </a>
                    <div style="font-size:11.5px;color:#94A3B8;margin-top:3px">
                      ${escHtml(r.place_area || 'المنزلة والمطرية')}
                    </div>
                  </td>
                  <td>
                    ${r.suggestedPhone ? `
                      <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(2,132,199,0.18);border:1px solid rgba(56,189,248,0.4);padding:4px 10px;border-radius:8px">
                        <span style="font-family:monospace;font-size:14px;font-weight:900;color:#38BDF8;direction:ltr">${escHtml(r.suggestedPhone)}</span>
                        <button type="button" class="btn btn-xs" style="padding:2px 6px;font-size:11px;background:#0284C7;color:#fff;border:none;border-radius:4px;cursor:pointer" onclick="navigator.clipboard.writeText('${escAttr(r.suggestedPhone)}');toast.success('تم نسخ الرقم');" title="نسخ الرقم">📋</button>
                        <a href="tel:${cleanSugg}" class="btn btn-xs" style="padding:2px 6px;font-size:11px;background:#10B981;color:#fff;border:none;border-radius:4px;text-decoration:none" title="اتصال تجريبي">📞</a>
                      </div>
                    ` : `
                      <span class="badge badge--pending">${escHtml(r.reason || 'معلومة غير صحيحة')}</span>
                    `}
                  </td>
                  <td>
                    ${r.current_phone ? `
                      <span style="direction:ltr;display:inline-block;font-size:12.5px;color:#CBD5E1">${escHtml(r.current_phone)}</span>
                    ` : `
                      <span class="badge" style="background:rgba(239,68,68,0.18);color:#F87171;font-size:11px;border:1px solid rgba(239,68,68,0.3)">غير متوفر</span>
                    `}
                  </td>
                  <td>
                    <div style="font-weight:800;font-size:13px;color:#F1F5F9">${escHtml(r.reporter_name || 'زائر متطوع')}</div>
                    ${r.note ? `<div style="font-size:11.5px;color:#FBBF24;margin-top:2px">💡 ملاحظة: ${escHtml(r.note)}</div>` : ''}
                    ${r.details && !r.details.startsWith('{') && r.details !== r.suggestedPhone ? `<div style="font-size:11px;color:#94A3B8;margin-top:2px">${escHtml(r.details)}</div>` : ''}
                  </td>
                  <td>
                    <div style="font-size:12px;color:#CBD5E1">${formatDate(r.created_at)}</div>
                  </td>
                  <td>
                    <span class="badge ${r.status === 'approved' ? 'badge--published' : (r.status === 'rejected' ? 'badge--rejected' : 'badge--pending')}">
                      ${r.status === 'approved' ? 'معتمد ومضاف ✓' : (r.status === 'rejected' ? 'مرفوض ✕' : 'قيد المراجعة ⏳')}
                    </span>
                    ${r.reviewed_by ? `<div style="font-size:10.5px;color:#94A3B8;margin-top:2px">بواسطة: ${escHtml(r.reviewed_by)}</div>` : ''}
                  </td>
                  <td>
                    ${isPending ? `
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        <button type="button" class="btn btn-xs btn-success" style="font-weight:900;gap:4px;padding:6px 10px;background:#10B981;border:none;color:#fff;border-radius:6px;cursor:pointer" onclick="window.approvePhoneReport('${escAttr(r.id)}', '${escAttr(r.suggestedPhone)}')">
                          <span>✓</span> <span>قبول وإضافة للمكان</span>
                        </button>
                        <button type="button" class="btn btn-xs btn-danger" style="font-weight:700;gap:3px;padding:6px 10px;background:rgba(239,68,68,0.2);border:1px solid #EF4444;color:#F87171;border-radius:6px;cursor:pointer" onclick="window.rejectPhoneReport('${escAttr(r.id)}')">
                          <span>✕</span> <span>رفض</span>
                        </button>
                      </div>
                    ` : `
                      <div style="display:flex;gap:6px;align-items:center">
                        <span style="font-size:11.5px;color:#94A3B8">مكتمل</span>
                        <button type="button" class="btn btn-xs btn-ghost" style="color:#EF4444;padding:4px 6px;font-size:12px;cursor:pointer" onclick="window.deletePhoneReport('${escAttr(r.id)}')">🗑️ حذف</button>
                      </div>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────
//  4. Categories
// ─────────────────────────────────────────────
async function renderAdminCategories($container) {
  if (!adminCache.categories || !adminCache.categoryRequests) {
    const [cat, catReqs, p] = await Promise.all([
      getCategories(), getCategoryRequestsTurso().catch(() => ({})), loadAdminPlacesMap()
    ]);
    adminCache.categories = cat || [];
    adminCache.categoryRequests = catReqs || {};
    adminCache.places = p || {};
  }

  const categories = adminCache.categories;
  const catRequests = Object.entries(adminCache.categoryRequests || {})
    .map(([id, r]) => ({ ...r, id }))
    .filter(r => r.status === 'pending');
  const allPlaces = Object.values(adminCache.places || {});

  categories.forEach(c => {
    c.placeCount = allPlaces.filter(p => p.categoryId === (c.slug || c.nameEn)).length;
  });

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header">
        <div>
          <h1 class="dashboard-header__title">إدارة وتدقيق التصنيفات (${categories.length})</h1>
          <div class="dashboard-header__subtitle">إضافة وتعديل وحذف تصنيفات الدليل واعتماد المقترحات الجديدة</div>
        </div>
        <button class="btn btn-primary" id="btn-add-category">
          ${ICONS.plus} إضافة تصنيف جديد
        </button>
      </div>

      <!-- Pending Category Requests -->
      ${catRequests.length > 0 ? `
        <div class="form-section" style="margin-bottom:24px;border:1.5px solid var(--secondary,#F5A623)">
          <h2 class="form-section__title" style="color:var(--secondary,#F5A623)">
            <span>${ICONS.star}</span> طلبات التصنيفات المقترحة من الأعضاء (${catRequests.length})
          </h2>
          <div class="dashboard-table-wrapper">
            <table class="dashboard-table">
              <thead>
                <tr>
                  <th>التصنيف المقترح</th>
                  <th>اسم المكان</th>
                  <th>صاحب الحساب</th>
                  <th>إجراءات الإدارة</th>
                </tr>
              </thead>
              <tbody>
                ${catRequests.map(req => `
                  <tr>
                    <td><strong style="font-size:1.05rem;color:var(--primary)">✨ ${escHtml(req.categoryName)}</strong></td>
                    <td>${escHtml(req.placeName || 'غير محدد')}</td>
                    <td>${escHtml(req.ownerName || 'مستخدم')}</td>
                    <td>
                      <div style="display:flex;gap:6px">
                        <button class="btn btn-xs btn-success" onclick="approveCategoryRequest('${escAttr(req.id)}', '${escAttr(req.categoryName)}')">
                          ${ICONS.check} اعتماد وتفعيل
                        </button>
                        <button class="btn btn-xs btn-outline" onclick="editAndApproveCategoryRequest('${escAttr(req.id)}', '${escAttr(req.categoryName)}')">
                          ${ICONS.edit} تعديل واعتماد
                        </button>
                        <button class="btn btn-xs btn-danger" onclick="rejectCategoryRequest('${escAttr(req.id)}')">
                          ${ICONS.x} رفض
                        </button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      <!-- Live Search in Admin Categories -->
      <div style="margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <div style="position:relative;flex:1;max-width:420px">
          <input 
            type="search" 
            id="admin-categories-search" 
            class="form-input" 
            placeholder="🔍 ابحث في التصنيفات والمهن الحالية (بالعربية أو الإنجليزية)..." 
            style="padding-right:38px;background:var(--surface)"
          />
          <span style="position:absolute;right:12px;top:50%;transform:translateY(-50%);pointer-events:none">🔎</span>
        </div>
        <div id="admin-cat-filter-count" style="font-size:12.5px;color:var(--text-muted);font-weight:600">
          عرض ${categories.length} تصنيف
        </div>
      </div>

      <div class="dashboard-table-wrapper">
        <table class="dashboard-table" id="admin-categories-table">
          <thead>
            <tr>
              <th>الأيقونة</th>
              <th>اسم التصنيف</th>
              <th>الاسم بالإنجليزية / Slug</th>
              <th>عدد الأماكن</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            ${categories.map(c => `
              <tr data-cat-row-name="${escAttr((c.name || '').toLowerCase())}" data-cat-row-slug="${escAttr((c.slug || c.nameEn || '').toLowerCase())}">
                <td style="font-size:1.5rem">${c.icon || '📁'}</td>
                <td><strong>${escHtml(c.name)}</strong></td>
                <td><code>${escHtml(c.slug || c.nameEn || '')}</code></td>
                <td><span class="chip chip--primary">${c.placeCount || 0} مكان</span></td>
                <td>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-xs btn-outline" onclick="editCategoryAdmin('${escAttr(c._key || c.slug)}', '${escAttr(c.name)}', '${escAttr(c.icon || '📁')}')">${ICONS.edit} تعديل</button>
                    <button class="btn btn-xs btn-danger" onclick="deleteCategoryAdmin('${escAttr(c._key || c.slug)}')">${ICONS.trash} حذف</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Live Categories Search Handler
  const adminCatSearch = document.getElementById('admin-categories-search');
  const catRows = document.querySelectorAll('#admin-categories-table tbody tr');
  const catCountEl = document.getElementById('admin-cat-filter-count');

  adminCatSearch?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    let matchCount = 0;
    catRows.forEach(row => {
      const name = row.getAttribute('data-cat-row-name') || '';
      const slug = row.getAttribute('data-cat-row-slug') || '';
      const match = !q || name.includes(q) || slug.includes(q);
      row.style.display = match ? '' : 'none';
      if (match) matchCount++;
    });
    if (catCountEl) {
      catCountEl.textContent = q ? `تم العثور على ${matchCount} من ${categories.length}` : `عرض ${categories.length} تصنيف`;
    }
  });

  document.getElementById('btn-add-category')?.addEventListener('click', () => {
    showAddCategoryModal(() => switchAdminSection('categories', false));
  });
}

function getCategoryCandidateEmojis(name = '') {
  const n = String(name || '').toLowerCase().trim();
  if (!n) return [];
  const candidates = [];

  const add = (...emojis) => {
    for (const e of emojis) {
      if (e && !candidates.includes(e)) candidates.push(e);
    }
  };

  // 1. Cashier, POS, Barcode, Accounting, Surveillance Cameras, Security & IT
  if (/كاشير|كاش|نقاط بيع|pos/.test(n)) add('📟', '📠', '🖨️', '🧾', '💳', '💰');
  if (/باركود|سكانر|قارئ باركود/.test(n)) add('🏷️', '📟', '📦', '📱');
  if (/محاسب|محاسبة|برامج محاسبة|دفاتر|حسابات|ضرائب|مالي/.test(n)) add('📊', '📈', '🧮', '💻', '🧾', '💵');
  if (/كاميرا|كاميرات|مراقبة|cctv|انذار|إنذار|امني|أمني|حراسة|سيكيورتي/.test(n)) add('📹', '🎥', '🛡️', '👁️', '📷', '🚨', '📡');
  if (/برمجة|سوفتوير|أنظمة|برامج|تطبيقات|مواقع|شبكات|it|تقنية|ذكاء اصطناعي/.test(n)) add('💻', '🖥️', '⌨️', '🖱️', '💾', '🌐', '⚙️');

  // 2. Fish & Seafood
  if (/سمك|أسماك|اسماك|سي فود|seafood|فسخاني|رنجة|جمبري|شواية سمك|فرن سمك|فرن وشواية سمك|ماكولات بحرية/.test(n)) {
    add('🐟', '🐠', '🦐', '🦀', '🦞', '🐙', '🦑', '🐡');
  }

  // 3. Bakery, Bread, Pastries, Sweets
  if (/مخبز|فرن|عيش|معجنات|فطائر|فطاطري|مخبوزات|حلواني|كيك|تورتة|حلويات|بسبوسة|كنافة/.test(n)) {
    add('🥖', '🍞', '🥐', '🥨', '🧁', '🍰', '🎂', '🍩', '🍪');
  }

  // 4. Meat, Poultry, Grill, Butcher
  if (/مشويات|شواية|كباب|كفتة|حاتي|مشوي|جزار|لحوم|مجزرة|كبدة/.test(n)) {
    add('🥩', '🍖', '🍗', '🥓', '🔪');
  }
  if (/دواجن|فراخ|طيور|بط|دجاج|حمام|أرانب/.test(n)) {
    add('🍗', '🥩', '🍖');
  }

  // 5. Supermarket, Groceries, Roastery, Spices
  if (/سوبر ماركت|ماركت|بقالة|تموين|هايبر|عطارة|مقلة|محمصة|لب|مكسرات|ألبان|جبن/.test(n)) {
    add('🛒', '🛍️', '🏪', '🥫', '🧺', '🍏', '🧀', '📦');
  }

  // 6. Pharmacy & Medicine
  if (/صيدلي|صيدلية|أدوية|دواء|مستلزمات طبية/.test(n)) {
    add('💊', '💉', '🩹', '🩺', '🧪', '🏥');
  }

  // 7. Dental & Teeth
  if (/أسنان|اسنان|تبييض|تقويم أسنان/.test(n)) {
    add('🦷', '🪥', '🩺');
  }

  // 8. Eyes & Optics
  if (/عيون|بصريات|نظارات|رمد|عدسات/.test(n)) {
    add('👓', '🕶️', '🔬', '👁️');
  }

  // 9. Labs & Radiology
  if (/معمل|تحاليل|أشعة|اشعة|رنين|سونار/.test(n)) {
    add('🔬', '🧪', '🧫', '🧬', '📄');
  }

  // 10. Hospital, Clinics, Doctors
  if (/مستشفى|طوارئ|إسعاف|مركز طبي/.test(n)) {
    add('🏥', '🚑', '🩺', '⚕️');
  }
  if (/طبيب|دكتور|عيادة|استشاري|أخصائي|كشف|جراحة|باطنة|أطفال|نساء وتوليد|عظام|جلدية|مخ واعصاب/.test(n)) {
    add('🩺', '🏥', '⚕️', '👨‍⚕️', '👩‍⚕️');
  }

  // 11. Cafe & Drinks
  if (/كافيه|مقهى|قهوة|كوفي|شاي|عصير|عصائر|مشروبات/.test(n)) {
    add('☕', '🍵', '🧃', '🥤', '🧋', '🥛', '🍹');
  }

  // 12. Restaurants & Fast Food
  if (/مطعم|مأكولات|وجبات|سندوتش|فول|طعمية|فلافل|شاورما|برجر|بيتزا|كشري|كريب|حواوشي/.test(n)) {
    add('🍽️', '🍴', '🍲', '🍳', '🌮', '🍔', '🍕', '🍟', '🍜');
  }

  // 13. Clothes, Tailor, Fashion
  if (/ملابس|أزياء|ازياء|فستان|بدل|رجالي|حريمي|أطفال|بوتيك|دراسات|طرح|عبايات/.test(n)) {
    add('👔', '👗', '🧥', '👚', '🥻', '👖', '🪡');
  }
  if (/خياط|ترزي|تفصيل|تطريز/.test(n)) {
    add('🪡', '🧵', '✂️', '👔', '👗');
  }

  // 14. Shoes & Bags
  if (/أحذية|احذية|شوز|كوتشي|شنط|جلود|محافظ/.test(n)) {
    add('👟', '👠', '👞', '👡', '👢', '👜', '🎒');
  }

  // 15. Jewelry, Gold, Watches
  if (/ذهب|مجوهرات|صاغة|فضة|ساعات|إكسسوارات|اكسسوارات/.test(n)) {
    add('💍', '💎', '👑', '🪙', '✨', '⌚');
  }

  // 16. Barbershop, Salon, Cosmetics, Perfumes
  if (/حلاق|حلاقة|صالون|كوافير|بيوتي|ميك اب|مكياج|عطور|برفان|تجميل/.test(n)) {
    add('✂️', '💈', '💇‍♂️', '💇‍♀️', '💅', '💄', '🧴', '🪞');
  }

  // 17. Carpentry & Furniture
  if (/نجار|نجارة|موبيليا|غرف نوم|أنتريه|صالون خشب|مطابخ|خشب/.test(n)) {
    add('🪚', '🪵', '🛋️', '🪑', '🛏️', '🚪');
  }

  // 18. Plumbing & Sanitary
  if (/سباك|سباكة|أدوات صحية|خلاطات|مواسير/.test(n)) {
    add('🔧', '🚰', '🚿', '🛁', '🔩');
  }

  // 19. Electricity & Lighting
  if (/كهربا|كهربائي|إنارة|لمبات|نجف|أدوات كهربائية/.test(n)) {
    add('⚡', '💡', '🔌', '🔦');
  }

  // 20. Blacksmith & Metal
  if (/حداد|حدادة|كريتال|فورفورجيه|حديد/.test(n)) {
    add('🔨', '⚒️', '🛠️', '🗜️', '⚙️');
  }

  // 21. Painting, Paints & Decor
  if (/نقاش|نقاشة|دهان|بويات|ديكور|ورق حائط|جبس|جبسون بورد/.test(n)) {
    add('🎨', '🖌️', '🖼️', '🎭');
  }

  // 22. Glass & Aluminum
  if (/ألوميتال|الوميتال|سيكوريت|زجاج|مرايات|واجهات/.test(n)) {
    add('🪟', '🧊', '🏢');
  }

  // 23. AC & Refrigeration & Home Appliances
  if (/تكييف|تبريد|صيانة أجهزة|غسالات|ثلاجات|بوتاجازات|أجهزة منزلية/.test(n)) {
    add('❄️', '🌬️', '🧊', '📺', '📻');
  }

  // 24. Mobile & Telecom
  if (/موبايل|هاتف|اتصالات|تليفون|صيانة موبايل|شواحن|جرابات/.test(n)) {
    add('📱', '📲', '☎️', '📞', '🔋');
  }

  // 25. Computers & Tech
  if (/كمبيوتر|لابتوب|طابعات|حبر|صيانة كمبيوتر/.test(n)) {
    add('💻', '🖥️', '⌨️', '🖱️', '🖨️');
  }

  // 26. Cars & Vehicles
  if (/سيارات|ميكانيك|كاوتش|غسيل سيارات|بنزين|قطع غيار سيارات|زيوت/.test(n)) {
    add('🚗', '🚘', '🚙', '🏎️', '⛽', '🛞', '🔧');
  }
  if (/موتوسيكل|دراجة|عجلة|توكتوك|تروسيكل|قطع غيار موتوسيكل/.test(n)) {
    add('🏍️', '🛵', '🚲');
  }

  // 27. Books, Stationery & Printing
  if (/مكتبة|تصوير|طباعة|كتب|ورق|أدوات مكتبية|مذكرات/.test(n)) {
    add('📚', '📖', '📝', '✏️', '✒️', '📄', '🖨️');
  }

  // 28. Law & Legal
  if (/محامي|استشارات قانونية|قانون|مجلس الدولة|توثيق/.test(n)) {
    add('⚖️', '📜', '🏛️');
  }

  // 29. Flowers & Gifts
  if (/زهور|ورد|هدايا|تغليف|تحف/.test(n)) {
    add('💐', '🌸', '🌹', '🌻', '🎁', '🎀');
  }

  // 30. Gym & Sports
  if (/جيم|رياضة|فتنس|كمال أجسام|تخسيس|ملاعب|كرة قدم/.test(n)) {
    add('🏋️', '🥊', '🥋', '⚽', '🏀', '🥇', '🏆');
  }

  // 31. Gaming & Entertainment
  if (/بلايستيشن|العاب|ألعاب|بلاي ستيشن|gaming|vr/.test(n)) {
    add('🎮', '🕹️', '🎲', '👾');
  }

  // 32. Real estate & Contracting
  if (/عقارات|شقق|سمسار|مقاولات|بناء|هندسة|مكتب هندسي/.test(n)) {
    add('🏢', '🏠', '🏡', '🏘️', '🏗️', '📐');
  }

  // 33. Education & Schools
  if (/مدرسة|حضانة|سنتر|دروس|تعليم|أكاديمية|تدريب|كورسات/.test(n)) {
    add('🎓', '🏫', '🎒', '✏️', '👩‍🏫');
  }

  // 34. Cleaning & Laundry
  if (/مغسلة|دراي كلين|تنظيف|مكوجي|سجاد/.test(n)) {
    add('🧺', '🧼', '🧹', '🧽');
  }

  // 35. Photography & Video Studios
  if (/استوديو|تصوير فوتوغرافي|فوتوسيشن|سيشن|فيديو/.test(n)) {
    add('📷', '📸', '🎥', '🎬');
  }

  return candidates;
}

function getBestUnusedCategoryEmoji(name = '', preferredEmoji = '', excludeCatId = null) {
  const existingCats = adminCache.categories || [];
  const usedIcons = new Set();
  const iconToCatMap = new Map();

  existingCats.forEach(c => {
    const cid = c._key || c.slug || c.id;
    if (excludeCatId && cid === excludeCatId) return;
    const ic = (c.icon || '').trim();
    if (ic && ic !== '📁') {
      usedIcons.add(ic);
      if (!iconToCatMap.has(ic)) iconToCatMap.set(ic, c.name || c.id);
    }
  });

  const pref = (preferredEmoji || '').trim();

  // If a valid preferred emoji was given and it is NOT used, keep it
  if (pref && pref !== '📁' && !usedIcons.has(pref)) {
    return { emoji: pref, replaced: false, prevOwner: null, original: pref };
  }

  const prevOwner = pref && usedIcons.has(pref) ? iconToCatMap.get(pref) : null;

  // 1. Try domain-specific candidates
  const candidates = getCategoryCandidateEmojis(name);
  for (const emoji of candidates) {
    if (emoji && !usedIcons.has(emoji)) {
      return { emoji, replaced: Boolean(pref && pref !== emoji), prevOwner, original: pref };
    }
  }

  // 2. High-quality general directory backup pool (ordered, distinctive)
  const backupPool = [
    '📟', '📠', '🖨️', '🧾', '💳', '📊', '🧮', '💻', '🖥️', '📹', '🛡️',
    '🏪', '🧺', '🛍️', '🥫', '🍞', '🥐', '🥨', '🧁', '🍰', '🎂',
    '🐠', '🦐', '🦀', '🐙', '🍖', '🥓', '🍵', '🧃', '🥤', '🍲',
    '🍳', '🌮', '🌯', '🥙', '💉', '🩹', '🔬', '🧪', '👗', '🧥',
    '👠', '👞', '👜', '🎒', '💎', '👑', '🪙', '💈', '💇‍♂️', '💅',
    '🛋️', '🪑', '🚰', '🚿', '💡', '🔌', '🛠️', '🖌️', '🖼️', '🧊',
    '📲', '☎️', '🚘', '🚙', '🛵', '🚲', '📖', '📝', '📜', '🏛️',
    '📈', '💵', '🌸', '🌹', '🎁', '🥊', '🥋', '🕹️', '🎲', '🏠',
    '🏡', '🏗️', '📐', '🎓', '🏫', '🚚', '🧼', '🧹', '📸', '🎬',
    '⭐', '🌟', '✨', '🏷️', '🔖', '📌', '📍', '🧭', '🎯', '🛎️'
  ];

  for (const emoji of backupPool) {
    if (!usedIcons.has(emoji)) {
      return { emoji, replaced: Boolean(pref && pref !== emoji), prevOwner, original: pref };
    }
  }

  return { emoji: '📁', replaced: false, prevOwner: null, original: pref };
}

function matchCategoryEmojiLocal(name = '') {
  return getBestUnusedCategoryEmoji(name, '').emoji;
}

function showAddCategoryModal(onDone) {
  const existingCats = adminCache.categories || [];
  const usedIconsSet = new Set(existingCats.map(c => (c.icon || '').trim()).filter(Boolean));
  const baseQuickEmojis = [
    '🐟','🥖','🥩','🍗','🍽️','☕','🛒','💊','🩺','🦷',
    '👔','🔧','⚡','🎨','🪚','📱','💻','🚗','📚','🏢',
    '📟','🧾','📹','🛡️','📊','🧮','📦','🏷️','💍','✂️',
    '👟','🪟','❄️','🏍️','⚖️','💐','🏋️','🎮','🧺','🧼'
  ];
  // Filter out any emojis already used in existing categories so only pristine available icons appear
  const availableQuickEmojis = baseQuickEmojis.filter(e => !usedIconsSet.has(e)).slice(0, 20);

  const modal = showModal({
    title: 'إضافة تصنيف جديد للدليل',
    content: `
      <div class="form-group">
        <label class="form-label">اسم التصنيف بالعربية <span class="required">*</span></label>
        <input type="text" id="cat-name-ar" class="form-input" required placeholder="مثال: فرن وشواية سمك، ورشة نجارة" />
      </div>
      <div class="form-group">
        <label class="form-label">الاسم بالإنجليزية <span class="required">*</span></label>
        <div style="display:flex;gap:8px">
          <input type="text" id="cat-name-en" class="form-input" required placeholder="Fish Bakery & Grill" style="direction:ltr;flex:1" />
          <button type="button" class="btn btn-secondary" id="btn-ai-cat-translate" style="white-space:nowrap">✨ AI ترجمة</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">الأيقونة <span class="required">*</span></label>
        <div style="display:flex;gap:8px">
          <input type="text" id="cat-icon" class="form-input" required placeholder="مثال: 🐟 أو 🥖" style="flex:1;font-size:18px;text-align:center" />
          <button type="button" class="btn btn-secondary" id="btn-ai-cat-icon" style="white-space:nowrap">✨ AI أيقونة</button>
        </div>
        <div class="cat-quick-emojis" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;padding:6px 8px;background:rgba(255,255,255,0.03);border-radius:10px;border:1px solid rgba(255,255,255,0.08)">
          <span style="font-size:11px;color:#94a3b8;align-self:center;margin-left:4px">اقتراحات سريعة غير مستخدمة:</span>
          ${availableQuickEmojis.map(e => `<button type="button" class="btn-quick-cat-emoji" data-emoji="${e}" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:6px;cursor:pointer;font-size:16px;padding:2px 7px;line-height:1.2">${e}</button>`).join('')}
        </div>
      </div>
    `,
    buttons: [
      {
        label: 'حفظ التصنيف',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const name = document.getElementById('cat-name-ar')?.value.trim();
          const slug = document.getElementById('cat-name-en')?.value.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
          let icon = document.getElementById('cat-icon')?.value.trim() || '📁';

          if (!name || !slug) {
            toast.warning('يرجى كتابة الاسم والـ Slug بالإنجليزية');
            return;
          }

          const existingCats = adminCache.categories || [];
          const normNewName = name.replace(/[\u064B-\u065F\u0670]/g, '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(ال)/, '').replace(/\s+/g, ' ').toLowerCase().trim();
          
          const nameCollision = existingCats.find(c => {
            const normC = String(c.name || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(ال)/, '').replace(/\s+/g, ' ').toLowerCase().trim();
            return normC === normNewName || String(c.name || '').trim().toLowerCase() === name.toLowerCase();
          });
          if (nameCollision) {
            toast.warning(`عفواً، يوجد تصنيف مسجل بهذا الاسم بالفعل ("${nameCollision.name}")`);
            return;
          }

          // If icon is already in use by another category, replace it immediately on the fly!
          if (icon && icon !== '📁') {
            const iconCollision = existingCats.find(c => (c.icon || '').trim() === icon);
            if (iconCollision) {
              const autoFix = getBestUnusedCategoryEmoji(name, '');
              if (autoFix.emoji && autoFix.emoji !== '📁') {
                icon = autoFix.emoji;
                document.getElementById('cat-icon').value = autoFix.emoji;
                toast.info(`الأيقونة كانت مستخدمة في "${iconCollision.name}"، تم استبدالها فوراً بـ (${autoFix.emoji})! اضغط حفظ مجدداً.`);
                return;
              }
            }
          }

          try {
            const newCat = {
              id: slug,
              slug,
              name,
              nameEn: document.getElementById('cat-name-en')?.value.trim() || slug,
              icon,
              order: Date.now(),
              isActive: true,
              placeCount: 0,
              createdAt: Date.now()
            };
            await saveCategoryTurso(newCat);
            if (adminCache.categories) {
              const existingIdx = adminCache.categories.findIndex(c => (c.slug || c.id) === slug);
              if (existingIdx >= 0) adminCache.categories[existingIdx] = newCat;
              else adminCache.categories.push(newCat);
            }
            toast.success('تمت إضافة التصنيف وحفظه في Turso بنجاح ✨');
            modal.close();
            onDone();
          } catch (err) {
            toast.error(err.message || 'فشل حفظ التصنيف');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });

  // Attach quick emoji click handlers with immediate duplicate replacement
  document.querySelectorAll('.btn-quick-cat-emoji').forEach(btn => {
    btn.addEventListener('click', () => {
      const emoji = btn.dataset.emoji;
      const catName = document.getElementById('cat-name-ar')?.value.trim() || '';
      const check = getBestUnusedCategoryEmoji(catName, emoji);
      const iconInput = document.getElementById('cat-icon');
      if (iconInput) {
        iconInput.value = check.emoji;
        if (check.replaced && check.prevOwner) {
          toast.info(`الأيقونة (${emoji}) مستخدمة بالفعل في تصنيف "${check.prevOwner}"، تم استبدالها فوراً بـ (${check.emoji}) ✨`);
        }
      }
    });
  });

  // Auto-detect and replace used emojis when typing or changing the icon input
  const iconInput = document.getElementById('cat-icon');
  const catNameInput = document.getElementById('cat-name-ar');

  const checkAndReplaceCurrentIcon = () => {
    const val = iconInput?.value?.trim();
    if (!val || val === '📁') return;
    const catName = catNameInput?.value?.trim() || '';
    const check = getBestUnusedCategoryEmoji(catName, val);
    if (check.replaced && check.prevOwner) {
      iconInput.value = check.emoji;
      toast.info(`الأيقونة (${val}) مستخدمة في تصنيف "${check.prevOwner}"، تم استبدالها فوراً بأيقونة فريدة (${check.emoji}) ✨`);
    }
  };

  iconInput?.addEventListener('input', checkAndReplaceCurrentIcon);
  iconInput?.addEventListener('change', checkAndReplaceCurrentIcon);
  iconInput?.addEventListener('blur', checkAndReplaceCurrentIcon);

  // Translation with auto-suggesting guaranteed UNUSED icon
  document.getElementById('btn-ai-cat-translate')?.addEventListener('click', async () => {
    const name = document.getElementById('cat-name-ar')?.value.trim();
    const btn = document.getElementById('btn-ai-cat-translate');
    if (!name) { toast.warning('اكتب اسم التصنيف بالعربية أولاً'); return; }
    const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳ جاري الترجمة...';
    try {
      let translatedText = '';
      
      // 1. Try Backend Worker endpoint
      try {
        const res = await fetch(WORKER_URL + '/api/ai/translate', {
          method:'POST',
          headers:{'Content-Type':'application/json', ...(await getIdToken() ? {Authorization:'Bearer '+await getIdToken()} : {})},
          body:JSON.stringify({name, category:'business-directory-category'})
        });
        if (res.ok) {
          const data = await res.json().catch(()=>({}));
          if (data.success && data.translatedName && !/[\u0600-\u06FF]/.test(data.translatedName)) {
            translatedText = String(data.translatedName).trim();
          }
        }
      } catch (_) {}

      // 2. Client-side Cloud Translation Fallback (MyMemory)
      if (!translatedText || /[\u0600-\u06FF]/.test(translatedText)) {
        try {
          const mmRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(name)}&langpair=ar|en`, {
            signal: AbortSignal.timeout(3500)
          });
          if (mmRes.ok) {
            const mmData = await mmRes.json();
            const text = mmData?.responseData?.translatedText;
            if (text && typeof text === 'string' && !/[\u0600-\u06FF]/.test(text) && !text.toUpperCase().includes('MYMEMORY')) {
              translatedText = text.trim();
            }
          }
        } catch (_) {}
      }

      // 3. Client-side Intelligent Synthesis Fallback
      if (!translatedText || /[\u0600-\u06FF]/.test(translatedText)) {
        try {
          const { translatePlaceName } = await import('../../services/ai.service.js');
          const localTrans = await translatePlaceName(name, 'Category');
          if (localTrans && !/[\u0600-\u06FF]/.test(localTrans)) {
            translatedText = localTrans.trim();
          }
        } catch (_) {}
      }

      if (!translatedText || /[\u0600-\u06FF]/.test(translatedText)) {
        throw new Error('تعذر ترجمة الاسم إلى الإنجليزية');
      }

      // Format nicely in Title Case
      const formatted = translatedText.split(/\s+/).map(w => {
        if (['&', 'and', 'of', 'the', 'in'].includes(w.toLowerCase())) return w.toLowerCase();
        return w.charAt(0).toUpperCase() + w.slice(1);
      }).join(' ');

      const enInput = document.getElementById('cat-name-en');
      if (enInput) enInput.value = formatted;

      // Auto-suggest icon guaranteed unused
      const curIconInput = document.getElementById('cat-icon');
      if (curIconInput && (!curIconInput.value || curIconInput.value === '📁')) {
        const autoIconCheck = getBestUnusedCategoryEmoji(name, '');
        if (autoIconCheck.emoji && autoIconCheck.emoji !== '📁') {
          curIconInput.value = autoIconCheck.emoji;
        }
      } else if (curIconInput && curIconInput.value) {
        const autoIconCheck = getBestUnusedCategoryEmoji(name, curIconInput.value);
        if (autoIconCheck.replaced && autoIconCheck.prevOwner) {
          curIconInput.value = autoIconCheck.emoji;
          toast.info(`الأيقونة (${autoIconCheck.original}) كانت مستخدمة في "${autoIconCheck.prevOwner}"، تم استبدالها فوراً بـ (${autoIconCheck.emoji}) ✨`);
        }
      }

      toast.success('تمت الترجمة إلى الإنجليزية بنجاح ✨');
    } catch(e) {
      toast.error(e.message || 'فشل الترجمة');
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });

  // AI Icon generation with STRICT immediate replacement if used!
  document.getElementById('btn-ai-cat-icon')?.addEventListener('click', async () => {
    const name = document.getElementById('cat-name-ar')?.value.trim();
    const btn = document.getElementById('btn-ai-cat-icon');
    if (!name) { toast.warning('اكتب اسم التصنيف بالعربية أولاً'); return; }
    const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳ جاري التوليد...';
    try {
      let candidate = '';

      // 1. Check local precision dictionary first
      const localCheck = getBestUnusedCategoryEmoji(name, '');
      if (localCheck.emoji && localCheck.emoji !== '📁') {
        candidate = localCheck.emoji;
      }

      // 2. Try Worker endpoint if not resolved
      if (!candidate || candidate === '📁') {
        try {
          const token = await getIdToken();
          if (token) {
            const res = await fetch(WORKER_URL + '/api/ai/category-icon', {
              method:'POST',
              headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
              body:JSON.stringify({name})
            });
            const data = await res.json().catch(()=>({}));
            if (res.ok && data.success && data.icon) {
              candidate = data.icon;
            }
          }
        } catch (_) {}
      }

      // 3. Guarantee that the chosen icon is strictly unused; replace immediately if used!
      const finalCheck = getBestUnusedCategoryEmoji(name, candidate);
      const finalIcon = finalCheck.emoji || '📁';
      document.getElementById('cat-icon').value = finalIcon;

      if (finalCheck.replaced && finalCheck.prevOwner) {
        toast.info(`الأيقونة المقترحة (${finalCheck.original}) مستخدمة بالفعل في تصنيف "${finalCheck.prevOwner}"، تم استبدالها فوراً بأيقونة فريدة (${finalIcon}) ✨`);
      } else {
        toast.success(`تم اختيار أيقونة فريدة (${finalIcon}) مناسبة للنشاط ✨`);
      }
    } catch(e) {
      toast.error(e.message || 'فشل توليد الأيقونة');
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });
}

// ─────────────────────────────────────────────
//  5. Users (إدارة الأعضاء والتحكم الشامل)
// ─────────────────────────────────────────────
async function renderAdminUsers($container) {
  // Load users, places, reviews, and banned IPs
  if (!adminCache.users) {
    adminCache.users = (await getAllUsersTurso()) || {};
  }
  if (!adminCache.places) {
    adminCache.places = (await loadAdminPlacesMap()) || {};
  }
  if (!adminCache.reviews) {
    adminCache.reviews = await getAllReviews();
  }

  const allPlaces = Object.entries(adminCache.places || {}).map(([id, p]) => ({ ...p, _id: p._id || p.id || id }));
  const allReviews = adminCache.reviews || [];
  const bannedIps = await getAllBannedIps();
  const bannedIpsMap = new Map();
  bannedIps.forEach(b => {
    if (b.ip) bannedIpsMap.set(b.ip, b);
  });

  const users = Object.entries(adminCache.users || {}).map(([uid, u]) => {
    const userPlaces = allPlaces.filter(p => p.ownerId === uid || (p.ownerEmail && u.email && p.ownerEmail.toLowerCase() === u.email.toLowerCase()));
    const userReviews = allReviews.filter(r => r.userId === uid || (r.userEmail && u.email && r.userEmail.toLowerCase() === u.email.toLowerCase()));
    const clientIp = u.lastIp || u.registrationIp || null;
    const isIpBlocked = clientIp && bannedIpsMap.has(clientIp);
    const pts = Number(u.points ?? u.loyalty?.points ?? 0);
    return {
      uid,
      ...u,
      points: pts,
      userPlaces,
      userReviews,
      clientIp,
      isIpBlocked,
      ipBanData: isIpBlocked ? bannedIpsMap.get(clientIp) : null
    };
  });

  const totalUsers = users.length;
  const totalGoldCoins = users.reduce((sum, u) => sum + (Number(u.points) || 0), 0);
  const usersWithCoins = users.filter(u => (Number(u.points) || 0) > 0);
  const usersWithCoinsCount = usersWithCoins.length;
  const vipUsersCount = users.filter(u => (Number(u.points) || 0) >= 1500).length;

  let _activeUserFilter = 'all';
  let _activeUserSort = 'newest';

  function applyFiltersAndSort(query = '') {
    let list = [...users];
    if (query) {
      const q = normalizeArabic(query.trim().toLowerCase());
      list = list.filter(u => {
        const name = normalizeArabic((u.name || '').toLowerCase());
        const email = (u.email || '').toLowerCase();
        const uid = (u.uid || '').toLowerCase();
        const ip = (u.clientIp || '').toLowerCase();
        return name.includes(q) || email.includes(q) || uid.includes(q) || ip.includes(q);
      });
    }
    if (_activeUserFilter === 'coins') {
      list = list.filter(u => (Number(u.points) || 0) > 0);
    } else if (_activeUserFilter === 'vip') {
      list = list.filter(u => (Number(u.points) || 0) >= 1500);
    } else if (_activeUserFilter === 'places') {
      list = list.filter(u => u.userPlaces && u.userPlaces.length > 0);
    } else if (_activeUserFilter === 'banned') {
      list = list.filter(u => u.isIpBlocked || u.status === 'suspended');
    }

    if (_activeUserSort === 'coins') {
      list.sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));
    } else if (_activeUserSort === 'places') {
      list.sort((a, b) => (b.userPlaces?.length || 0) - (a.userPlaces?.length || 0));
    } else if (_activeUserSort === 'reviews') {
      list.sort((a, b) => (b.userReviews?.length || 0) - (a.userReviews?.length || 0));
    }
    return list;
  }

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px">
        <div>
          <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:900;display:flex;align-items:center;gap:10px">
            <span>👥</span>
            <span>إدارة المستخدمين ورصيد الذهبيات (${totalUsers})</span>
          </h1>
          <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
            معرفة رصيد كل مستخدم من ذهبيات الدليل 🪙، شحن وتعديل الأرصدة، الرقابة على التعليقات والأماكن، وحظر الـ IP
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="btn btn-sm btn-outline" id="btn-admin-show-banned-ips" style="border-radius:8px;font-weight:800;border-color:rgba(239,68,68,0.5);color:#EF4444">
            🚫 المحظورين (${bannedIps.length})
          </button>
          <button class="btn btn-sm btn-outline" id="btn-admin-refresh-users" style="border-radius:8px;font-weight:700">
            🔄 تحديث
          </button>
        </div>
      </div>

      <!-- Quick Stats Grid -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:12px;margin-bottom:20px">
        <div class="stat-card" style="background:#0F273D;padding:15px;border-radius:14px;border:1.5px solid rgba(255,255,255,0.08)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6)">إجمالي المستخدمين المسجلين</div>
          <div style="font-size:1.7rem;font-weight:900;color:#38BDF8;margin-top:4px">${totalUsers.toLocaleString('ar-EG')}</div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:15px;border-radius:14px;border:1.5px solid rgba(245,166,35,0.35);box-shadow:0 0 16px rgba(245,166,35,0.12)">
          <div style="font-size:12px;color:#F5A623;font-weight:800">إجمالي ذهبيات المستخدمين 🪙</div>
          <div style="font-size:1.7rem;font-weight:900;color:#F5A623;margin-top:4px">${totalGoldCoins.toLocaleString('ar-EG')} <span style="font-size:13px">ذهبية</span></div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:15px;border-radius:14px;border:1.5px solid rgba(16,185,129,0.25)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6)">محافظ بها رصيد نشط 👛</div>
          <div style="font-size:1.7rem;font-weight:900;color:#10B981;margin-top:4px">${usersWithCoinsCount.toLocaleString('ar-EG')} <span style="font-size:13px">مستخدم</span></div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:15px;border-radius:14px;border:1.5px solid rgba(147,51,234,0.25)">
          <div style="font-size:12px;color:rgba(255,255,255,0.6)">رتب VIP والخبراء (1,500+) 👑</div>
          <div style="font-size:1.7rem;font-weight:900;color:#C084FC;margin-top:4px">${vipUsersCount.toLocaleString('ar-EG')} <span style="font-size:13px">عضو</span></div>
        </div>
      </div>

      <!-- Search & Filter Controls Bar -->
      <div style="background:#0F273D;border-radius:14px;padding:14px;border:1px solid rgba(255,255,255,0.08);margin-bottom:18px;display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input type="text" id="admin-user-search-input" class="form-input" placeholder="🔍 ابحث بالاسم، البريد، الهاتف، معرف UID، أو عنوان IP..." style="flex:1;min-width:260px;background:rgba(0,0,0,0.25);color:#fff;border:1px solid rgba(255,255,255,0.15);border-radius:10px;padding:9px 14px;font-size:13px" />
          
          <select id="select-admin-user-sort" class="form-select" style="width:auto;min-width:180px;background:rgba(0,0,0,0.25);color:#fff;border:1px solid rgba(255,255,255,0.15);border-radius:10px;padding:9px 12px;font-size:12.5px;font-weight:700">
            <option value="newest">ترتيب: الأحدث تسجيلاً</option>
            <option value="coins">ترتيب: الأكثر ذهبيات 🪙</option>
            <option value="places">ترتيب: الأكثر أماكن 🏪</option>
            <option value="reviews">ترتيب: الأكثر تعليقات ⭐</option>
          </select>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-xs btn-user-filter active" data-filter="all" style="border-radius:8px;padding:5px 12px;font-weight:800;background:#38BDF8;color:#0B1E30;border:none">
            🔘 الكل (${totalUsers})
          </button>
          <button type="button" class="btn btn-xs btn-user-filter" data-filter="coins" style="border-radius:8px;padding:5px 12px;font-weight:800;background:rgba(245,166,35,0.15);color:#F5A623;border:1px solid rgba(245,166,35,0.3)">
            🪙 أصحاب الرصيد الذهبي (${usersWithCoinsCount})
          </button>
          <button type="button" class="btn btn-xs btn-user-filter" data-filter="vip" style="border-radius:8px;padding:5px 12px;font-weight:800;background:rgba(147,51,234,0.15);color:#C084FC;border:1px solid rgba(147,51,234,0.3)">
            👑 رتب VIP (${vipUsersCount})
          </button>
          <button type="button" class="btn btn-xs btn-user-filter" data-filter="places" style="border-radius:8px;padding:5px 12px;font-weight:800;background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.8);border:1px solid rgba(255,255,255,0.15)">
            🏪 أصحاب الأنشطة
          </button>
          <button type="button" class="btn btn-xs btn-user-filter" data-filter="banned" style="border-radius:8px;padding:5px 12px;font-weight:800;background:rgba(239,68,68,0.12);color:#EF4444;border:1px solid rgba(239,68,68,0.3)">
            🚫 المحظورين IP
          </button>
        </div>
      </div>

      <div class="dashboard-table-wrapper" style="background:#0F273D;border-radius:14px;border:1px solid rgba(255,255,255,0.1);overflow-x:auto">
        <table class="dashboard-table" style="width:100%;border-collapse:collapse;min-width:980px" id="admin-users-table">
          <thead>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.7);font-size:12.5px">
              <th style="padding:12px;text-align:right">المستخدم والـ IP</th>
              <th style="padding:12px;text-align:center">الأماكن التابعة 🏪</th>
              <th style="padding:12px;text-align:center">التعليقات ⭐</th>
              <th style="padding:12px;text-align:center">رصيد الذهبيات والرتبة 🪙</th>
              <th style="padding:12px;text-align:center">الصلاحية</th>
              <th style="padding:12px;text-align:center">الحالة</th>
              <th style="text-align:center;padding:12px">لوحة التحكم السريعة</th>
            </tr>
          </thead>
          <tbody id="admin-users-tbody">
            ${_buildAdminUserRows(users)}
          </tbody>
        </table>
      </div>
    </div>
  `;

  function updateTable() {
    const searchVal = $container.querySelector('#admin-user-search-input')?.value || '';
    const filtered = applyFiltersAndSort(searchVal);
    $container.querySelector('#admin-users-tbody').innerHTML = _buildAdminUserRows(filtered);
    _bindAdminUserRowEvents($container, filtered);
  }

  // Filter Pills Handler
  $container.querySelectorAll('.btn-user-filter').forEach(btn => {
    btn.addEventListener('click', () => {
      $container.querySelectorAll('.btn-user-filter').forEach(b => {
        b.classList.remove('active');
        b.style.background = 'rgba(255,255,255,0.06)';
        b.style.color = 'rgba(255,255,255,0.8)';
        b.style.border = '1px solid rgba(255,255,255,0.15)';
      });
      btn.classList.add('active');
      btn.style.background = '#38BDF8';
      btn.style.color = '#0B1E30';
      btn.style.border = 'none';
      _activeUserFilter = btn.dataset.filter;
      updateTable();
    });
  });

  // Sort Dropdown Handler
  $container.querySelector('#select-admin-user-sort')?.addEventListener('change', (e) => {
    _activeUserSort = e.target.value;
    updateTable();
  });

  // Search Input Handler
  const searchInput = $container.querySelector('#admin-user-search-input');
  searchInput?.addEventListener('input', () => {
    updateTable();
  });

  // Refresh Button
  $container.querySelector('#btn-admin-refresh-users')?.addEventListener('click', async () => {
    adminCache.users = null;
    adminCache.places = null;
    adminCache.reviews = null;
    await renderAdminUsers($container);
  });

  // Banned IPs modal button
  $container.querySelector('#btn-admin-show-banned-ips')?.addEventListener('click', () => {
    openAdminBannedIpsModal(bannedIps, async () => {
      await renderAdminUsers($container);
    });
  });

  _bindAdminUserRowEvents($container, users);
}

function _buildAdminUserRows(usersList) {
  if (!usersList.length) {
    return `<tr><td colspan="7" style="text-align:center;padding:30px;color:rgba(255,255,255,0.5)">لا يوجد مستخدمون مطابقون</td></tr>`;
  }

  return usersList.map(u => {
    const pts = Number(u.points ?? u.loyalty?.points ?? 0);
    const lvlInfo = getLoyaltyLevelInfo(pts);
    const lvl = lvlInfo.currentLevel;
    const placesCount = u.userPlaces?.length || u.placesCount || 0;
    const reviewsCount = u.userReviews?.length || 0;

    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.05)">
        <!-- User Info & IP -->
        <td style="padding:12px">
          <div style="display:flex;align-items:center;gap:10px">
            <img src="${u.photoURL || './icons/icon-72x72.png'}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1px solid rgba(255,255,255,0.2);flex-shrink:0" />
            <div style="min-width:0">
              <strong style="color:#fff;font-size:13.5px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(u.name || u.displayName || 'مستخدم')}</strong>
              <div style="font-size:11.5px;color:rgba(255,255,255,0.65)">${escHtml(u.email || u.phone || 'بدون بريد')}</div>
              <div style="display:flex;gap:6px;align-items:center;margin-top:3px;flex-wrap:wrap">
                <span style="font-size:10px;background:rgba(255,255,255,0.08);padding:1px 5px;border-radius:4px;color:rgba(255,255,255,0.5)">UID: ${escHtml((u.uid || u.id || '').slice(0, 8))}...</span>
                ${u.clientIp ? `
                  <span class="badge ${u.isIpBlocked ? 'badge--rejected' : ''}" style="font-size:10px;padding:1px 6px;border-radius:4px;background:${u.isIpBlocked ? '#EF4444' : 'rgba(14,165,233,0.15)'};color:${u.isIpBlocked ? '#fff' : '#38BDF8'}">
                    IP: ${escHtml(u.clientIp)} ${u.isIpBlocked ? '🚫 محظور' : ''}
                  </span>
                ` : '<span style="font-size:10px;color:rgba(255,255,255,0.3)">IP: غير مسجل</span>'}
              </div>
            </div>
          </div>
        </td>

        <!-- Places Button -->
        <td style="text-align:center;padding:10px">
          <button class="btn btn-xs btn-user-places-modal" data-uid="${escAttr(u.uid || u.id)}" style="background:rgba(14,165,233,0.15);color:#38BDF8;border:1px solid rgba(14,165,233,0.3);border-radius:8px;font-weight:800;padding:4px 10px;font-size:11.5px">
            🏪 ${placesCount} ${placesCount === 1 ? 'مكان' : 'أماكن'}
          </button>
        </td>

        <!-- Reviews Button -->
        <td style="text-align:center;padding:10px">
          <button class="btn btn-xs btn-user-reviews-modal" data-uid="${escAttr(u.uid || u.id)}" style="background:rgba(245,166,35,0.15);color:#F5A623;border:1px solid rgba(245,166,35,0.3);border-radius:8px;font-weight:800;padding:4px 10px;font-size:11.5px">
            💬 ${reviewsCount} ${reviewsCount === 1 ? 'تعليق' : 'تعليقات'}
          </button>
        </td>

        <!-- Dalil Gold Coins & Rank -->
        <td style="text-align:center;padding:10px">
          <div style="display:inline-flex;flex-direction:column;align-items:center;gap:4px">
            <div style="display:inline-flex;align-items:center;gap:5px;background:rgba(245,166,35,0.12);border:1.5px solid rgba(245,166,35,0.35);padding:3px 10px;border-radius:999px;box-shadow:0 2px 8px rgba(245,166,35,0.15)">
              <span style="font-size:14px">🪙</span>
              <strong style="font-size:14px;color:#F5A623">${pts.toLocaleString('ar-EG')}</strong>
              <span style="font-size:10.5px;color:rgba(255,255,255,0.75)">ذهبية</span>
            </div>
            <span class="badge" style="background:rgba(255,255,255,0.06);color:${lvl.color};border:1px solid ${lvl.color}40;font-weight:800;padding:2px 8px;border-radius:6px;font-size:10.5px">
              ${lvl.icon} ${lvl.name}
            </span>
          </div>
        </td>

        <!-- Role -->
        <td style="text-align:center;padding:10px">
          <button class="btn btn-xs btn-user-toggle-role" data-uid="${escAttr(u.uid || u.id)}" data-role="${escAttr(u.role || 'user')}" title="انقر لتبديل الصلاحية" style="font-size:11px;padding:3px 8px;border-radius:6px;border:none;background:${u.role === 'admin' || u.role === 'superadmin' ? '#F5A623' : 'rgba(255,255,255,0.1)'};color:${u.role === 'admin' || u.role === 'superadmin' ? '#0B1E30' : '#fff'};font-weight:800">
            ${u.role === 'superadmin' ? '👑 سوبر آدمن' : (u.role === 'admin' ? '⭐ مشرف' : 'عضو')}
          </button>
        </td>

        <!-- Status -->
        <td style="text-align:center;padding:10px">
          ${u.status === 'suspended' 
            ? '<span class="badge badge--rejected" style="font-size:11px">موقوف</span>' 
            : '<span class="badge badge--published" style="font-size:11px">نشط</span>'
          }
        </td>

        <!-- Actions -->
        <td style="text-align:center;padding:10px;white-space:nowrap">
          <div style="display:inline-flex;gap:5px;align-items:center">
            <!-- Points / Coins Modal Button -->
            <button class="btn btn-xs btn-edit-user-points" data-uid="${escAttr(u.uid || u.id)}" data-name="${escAttr(u.name || u.displayName || 'المستخدم')}" data-pts="${pts}" title="شحن وتعديل رصيد الذهبيات" style="background:linear-gradient(135deg,#F5A623,#D97706);color:#0B1E30;font-weight:900;border:none;border-radius:8px;padding:5px 9px;font-size:11.5px;box-shadow:0 2px 8px rgba(245,166,35,0.25);cursor:pointer">
              🪙 شحن/تعديل
            </button>

            <!-- Suspend / Activate Account -->
            <button class="btn btn-xs ${u.status === 'suspended' ? 'btn-success' : 'btn-outline'}" onclick="toggleUserStatus('${escAttr(u.uid || u.id)}', '${u.status === 'suspended' ? 'active' : 'suspended'}')" title="${u.status === 'suspended' ? 'تفعيل الحساب' : 'إيقاف الحساب'}" style="border-radius:6px;padding:4px 8px;font-size:11.5px;${u.status === 'suspended' ? '' : 'color:#EF4444;border-color:rgba(239,68,68,0.4)'}">
              ${u.status === 'suspended' ? '✓ تفعيل' : '✕ إيقاف'}
            </button>

            <!-- IP Ban Modal Button -->
            <button class="btn btn-xs btn-ban-user-ip" data-uid="${escAttr(u.uid || u.id)}" data-name="${escAttr(u.name || u.displayName || 'المستخدم')}" data-ip="${escAttr(u.clientIp || '')}" title="حظر شامل لعنوان IP والجهاز" style="background:rgba(239,68,68,0.15);color:#EF4444;border:1px solid rgba(239,68,68,0.4);border-radius:6px;padding:4px 8px;font-size:11.5px;font-weight:800">
              🚫 حظر IP
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function _bindAdminUserRowEvents($container, usersList) {
  const usersMap = new Map();
  usersList.forEach(u => usersMap.set(u.uid, u));

  // Points Modal
  $container.querySelectorAll('.btn-edit-user-points').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-uid');
      const name = btn.getAttribute('data-name') || 'المستخدم';
      const curPts = parseInt(btn.getAttribute('data-pts'), 10) || 0;
      openAdminUserPointsModal(uid, name, curPts, async () => {
        adminCache.users = null;
        await renderAdminUsers($container);
      });
    });
  });

  // Places Modal
  $container.querySelectorAll('.btn-user-places-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-uid');
      const user = usersMap.get(uid);
      if (user) {
        openAdminUserPlacesModal(user, async () => {
          adminCache.places = null;
          await renderAdminUsers($container);
        });
      }
    });
  });

  // Reviews Modal
  $container.querySelectorAll('.btn-user-reviews-modal').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-uid');
      const user = usersMap.get(uid);
      if (user) {
        openAdminUserReviewsModal(user, async () => {
          adminCache.reviews = null;
          await renderAdminUsers($container);
        });
      }
    });
  });

  // Toggle Admin / Member Role
  $container.querySelectorAll('.btn-user-toggle-role').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.getAttribute('data-uid');
      const currentRole = btn.getAttribute('data-role');
      if (currentRole === 'superadmin') {
        toast.info('حساب السوبر أدمن محمي دائماً ولا يمكن تعديله');
        return;
      }
      const newRole = currentRole === 'admin' ? 'user' : 'admin';
      const ok = await showConfirm({
        title: newRole === 'admin' ? 'ترقية لمشرف' : 'تخفيض إلى عضو عادي',
        message: `هل أنت متأكد من تغيير صلاحية هذا المستخدم إلى (${newRole === 'admin' ? 'مشرف على المنصة' : 'عضو عادي'})؟`
      });
      if (ok) {
        try {
          await updateUserTurso(uid, { role: newRole });
          await dbUpdate(`users/${uid}`, { role: newRole }).catch(() => {});
          if (adminCache.users && adminCache.users[uid]) {
            adminCache.users[uid].role = newRole;
          }
          toast.success('تم تعديل الصلاحية بنجاح');
          await renderAdminUsers($container);
        } catch (err) {
          toast.error('فشل تعديل الصلاحية');
        }
      }
    });
  });

  // IP Ban Modal
  $container.querySelectorAll('.btn-ban-user-ip').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-uid');
      const user = usersMap.get(uid);
      if (user) {
        openAdminUserBanModal(user, async () => {
          adminCache.users = null;
          await renderAdminUsers($container);
        });
      }
    });
  });
}

/**
 * Modal to Edit / Award Points & Change Loyalty Rank
 */
/**
 * Modal to Edit / Award Points & Change Loyalty Rank
 */
function openAdminUserPointsModal(uid, userName, currentPoints, onDone) {
  let selectedPresetLevel = null;
  const currentPts = parseInt(currentPoints, 10) || 0;

  const modal = showModal({
    title: `🪙 تعديل رصيد الذهبيات والنقاط: ${escHtml(userName)}`,
    size: 'md',
    content: `
      <form id="form-admin-user-points" style="display:flex;flex-direction:column;gap:16px" onsubmit="return false">
        
        <div style="background:rgba(245,166,35,0.08);border:1.5px solid rgba(245,166,35,0.3);border-radius:14px;padding:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
          <div>
            <div style="font-size:12px;color:rgba(255,255,255,0.7)">الرصيد الحالي من ذهبيات الدليل والنقاط:</div>
            <div style="font-size:1.7rem;font-weight:900;color:#F5A623" id="admin-user-live-pts-display">${currentPts.toLocaleString('ar-EG')} ذهبية 🪙</div>
          </div>
          <div style="text-align:left">
            <span class="badge" style="font-size:13px;font-weight:800;padding:5px 12px;background:#F5A623;color:#0B1E30;border-radius:9999px" id="admin-user-live-lvl-badge">
              ${getLoyaltyLevelInfo(currentPts).currentLevel.icon} ${getLoyaltyLevelInfo(currentPts).currentLevel.name}
            </span>
          </div>
        </div>

        <!-- Quick Rank Picker -->
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-weight:800">ترقية مباشرة إلى رتبة:</label>
          <select id="select-admin-target-rank" class="form-select" style="font-weight:700">
            <option value="">-- اختر رتبة لتحديد النقاط والذهبيات تلقائياً --</option>
            <option value="5000">👑 نخبة المنزلة والمطرية VIP (5,000+ ذهبية - يفتح التوثيق الفوري)</option>
            <option value="3500">💎 مساهم موثوق ذهبي (3,500 ذهبية)</option>
            <option value="1500">🥇 خبير المنزلة والمطرية (1,500 ذهبية)</option>
            <option value="500">🥈 مساهم نشط (500 ذهبية)</option>
            <option value="0">🥉 مستكشف مبتدئ (0 ذهبية)</option>
          </select>
        </div>

        <!-- Direct Points Input -->
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-weight:800">أو حدد إجمالي الرصيد الجديد (ذهبيات / نقاط):</label>
          <input type="number" id="input-admin-new-points" class="form-input" value="${currentPts}" min="0" max="100000" step="10" required style="font-weight:800;font-size:15px" />
        </div>

        <!-- Quick Increment Buttons -->
        <div>
          <div style="font-size:12px;color:rgba(255,255,255,0.7);margin-bottom:6px;font-weight:700">إضافة سريعة للرصيد الحالي:</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-xs btn-outline btn-quick-add-pts" data-add="100" style="border-radius:8px;font-weight:700">+100</button>
            <button type="button" class="btn btn-xs btn-outline btn-quick-add-pts" data-add="500" style="border-radius:8px;font-weight:700">+500 🪙</button>
            <button type="button" class="btn btn-xs btn-outline btn-quick-add-pts" data-add="1000" style="border-radius:8px;font-weight:700">+1,000 🪙</button>
            <button type="button" class="btn btn-xs btn-outline btn-quick-add-pts" data-add="5000" style="color:#10B981;border-color:#10B981;font-weight:800;border-radius:8px">+5,000 (توثيق فوري 👑)</button>
          </div>
        </div>

        <!-- Reason / Note -->
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-weight:800">ملاحظة / سبب المنح:</label>
          <input type="text" id="input-admin-points-note" class="form-input" value="مكافأة وترقية من إدارة دليل المنزلة والمطرية" />
        </div>

      </form>
    `,
    buttons: [
      {
        label: '💾 حفظ وتحديث الرتبة فوراً',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const newPts = parseInt(document.getElementById('input-admin-new-points')?.value, 10);
          const note = document.getElementById('input-admin-points-note')?.value.trim() || 'تحديث رصيد من الإدارة';

          if (isNaN(newPts) || newPts < 0) {
            toast.warning('يرجى إدخال عدد نقاط صالح');
            return;
          }

          try {
            await updateUserTurso(uid, { points: newPts, note });
            const curAuthUser = getCurrentUser();
            if (curAuthUser && (curAuthUser.uid === uid || curAuthUser.id === uid)) {
              setStoredCoinsBalance(newPts);
            }
            // 2. Refresh local in-memory cache directly
            if (adminCache.users && adminCache.users[uid]) {
              adminCache.users[uid].points = newPts;
              adminCache.users[uid].loyalty = {
                ...(adminCache.users[uid].loyalty || {}),
                points: newPts,
                totalEarned: Math.max(newPts, currentPts)
              };
            }

            toast.success(`تم تحديث رتبة ورصيد ${userName} إلى ${newPts.toLocaleString('ar-EG')} نقطة بنجاح! ✨`);
            modal.close();
            if (onDone) onDone();
          } catch (err) {
            toast.error(err.message || 'فشل حفظ النقاط');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });

  // Handle Rank Picker change
  document.getElementById('select-admin-target-rank')?.addEventListener('change', (e) => {
    if (e.target.value !== '') {
      const input = document.getElementById('input-admin-new-points');
      if (input) {
        input.value = e.target.value;
        const pts = parseInt(e.target.value, 10) || 0;
        const lvl = getLoyaltyLevelInfo(pts).currentLevel;
        const badge = document.getElementById('admin-user-live-lvl-badge');
        if (badge) badge.innerHTML = `${lvl.icon} ${lvl.name}`;
      }
    }
  });

  // Handle Quick Add buttons
  document.querySelectorAll('.btn-quick-add-pts').forEach(btn => {
    btn.addEventListener('click', () => {
      const add = parseInt(btn.getAttribute('data-add'), 10) || 0;
      const input = document.getElementById('input-admin-new-points');
      if (input) {
        const val = (parseInt(input.value, 10) || 0) + add;
        input.value = val;
        const lvl = getLoyaltyLevelInfo(val).currentLevel;
        const badge = document.getElementById('admin-user-live-lvl-badge');
        if (badge) badge.innerHTML = `${lvl.icon} ${lvl.name}`;
      }
    });
  });
}

/**
 * Modal to View, Edit, and Delete Places Owned by User
 */
function openAdminUserPlacesModal(user, onDone) {
  const places = user.userPlaces || [];
  
  const modal = showModal({
    title: `🏪 أماكن المستخدم: ${escHtml(user.name || 'مستخدم')} (${places.length})`,
    size: 'lg',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div style="font-size:13px;color:rgba(255,255,255,0.85);background:rgba(14,165,233,0.12);border:1px solid rgba(14,165,233,0.25);padding:12px 16px;border-radius:12px;line-height:1.5">
          ℹ️ قائمة بجميع الأنشطة والأماكن التي أضافها هذا المستخدم. يمكنك مشاهدتها، تعديل بياناتها، نقل ملكيتها لمستخدم آخر، أو حذفها نهائياً.
        </div>

        ${places.length === 0 ? `
          <div style="text-align:center;padding:36px;color:rgba(255,255,255,0.6)">
            <div style="font-size:36px;margin-bottom:8px">🏪</div>
            لم يقم هذا المستخدم بإضافة أي أماكن حتى الآن.
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto;padding-left:4px">
            ${places.map(p => {
              const placeId = p._id || p.id;
              const slugOrId = p.slug || placeId;
              return `
                <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                  <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">
                    <img src="${p.logoUrl || ATM_UNIFIED_LOGO}" style="width:46px;height:46px;border-radius:10px;object-fit:cover;border:1px solid rgba(255,255,255,0.2);flex-shrink:0" onerror="this.src='./icons/icon-72x72.png'" />
                    <div style="min-width:0">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <strong style="color:#ffffff;font-size:14.5px;font-weight:700">${escHtml(p.name || 'بدون اسم')}</strong>
                        ${p.verified ? '<span class="badge badge--verified" style="font-size:10px">موثق ✓</span>' : ''}
                        ${p.isSponsored ? '<span class="badge" style="font-size:10px;background:#F5A623;color:#0B1E30;font-weight:800">إعلان ممول ★</span>' : ''}
                      </div>
                      <div style="font-size:12px;color:rgba(255,255,255,0.7);margin-top:3px">
                        ${escHtml(p.categoryName || 'بدون تصنيف')} • ${escHtml(p.area || 'المنزلة')} ${p.phone ? '• ' + escHtml(p.phone) : ''}
                      </div>
                    </div>
                  </div>

                  <div style="display:flex;gap:6px;align-items:center">
                    <a href="${getPlaceUrl(slugOrId)}" target="_blank" class="btn btn-xs" style="background:rgba(56,189,248,0.12);color:#38BDF8;border:1px solid rgba(56,189,248,0.3);border-radius:6px;padding:5px 10px;font-size:11.5px;font-weight:600;text-decoration:none" title="مشاهدة المكان">
                      👁️ مشاهدة
                    </a>
                    <button class="btn btn-xs btn-user-place-edit" data-id="${escAttr(placeId)}" style="background:#0EA5E9;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:11.5px;font-weight:600;cursor:pointer" title="تعديل المكان">
                      ✏️ تعديل
                    </button>
                    <button class="btn btn-xs btn-user-place-transfer" data-id="${escAttr(placeId)}" style="background:rgba(245,166,35,0.15);color:#F5A623;border:1px solid rgba(245,166,35,0.3);border-radius:6px;padding:5px 10px;font-size:11.5px;font-weight:600;cursor:pointer" title="نقل الملكية">
                      🔄 نقل
                    </button>
                    <button class="btn btn-xs btn-user-place-delete" data-id="${escAttr(placeId)}" data-name="${escAttr(p.name)}" style="background:rgba(239,68,68,0.15);color:#EF4444;border:1px solid rgba(239,68,68,0.3);border-radius:6px;padding:5px 10px;font-size:11.5px;font-weight:600;cursor:pointer" title="حذف المكان">
                      🗑️ حذف
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `,
    buttons: [
      { label: 'إغلاق', type: 'ghost', closeOnClick: true }
    ]
  });

  // Attach Place Actions
  const modalEl = document.querySelector('.modal-content') || document.body;
  
  modalEl.querySelectorAll('.btn-user-place-edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-id');
      modal.close();
      if (typeof window.editPlaceAdmin === 'function') window.editPlaceAdmin(pid);
    });
  });

  modalEl.querySelectorAll('.btn-user-place-transfer').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-id');
      modal.close();
      if (typeof window.transferPlaceOwnershipAdmin === 'function') window.transferPlaceOwnershipAdmin(pid);
    });
  });

  modalEl.querySelectorAll('.btn-user-place-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      const pid = btn.getAttribute('data-id');
      const pname = btn.getAttribute('data-name');
      const ok = await showConfirm({
        title: 'حذف المكان نهائياً',
        message: `هل أنت متأكد من حذف المكان "${pname}" نهائياً من الدليل؟ لا يمكن التراجع عن هذا الإجراء.`
      });
      if (ok) {
        try {
          await invalidateLocalPlaceCache(pid);
          await dbRemove(`places/${pid}`);
          if (adminCache.places && adminCache.places[pid]) delete adminCache.places[pid];
          toast.success('تم حذف المكان بنجاح');
          modal.close();
          if (onDone) onDone();
        } catch (err) {
          toast.error('فشل حذف المكان');
        }
      }
    });
  });
}

/**
 * Modal to View, Edit, and Delete Comments/Reviews Written by User
 */
function openAdminUserReviewsModal(user, onDone) {
  const reviews = user.userReviews || [];

  const modal = showModal({
    title: `💬 تعليقات وتقييمات: ${escHtml(user.name || 'مستخدم')} (${reviews.length})`,
    size: 'lg',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div style="font-size:13px;color:rgba(255,255,255,0.85);background:rgba(14,165,233,0.12);border:1px solid rgba(14,165,233,0.25);padding:12px 16px;border-radius:12px;line-height:1.5">
          ℹ️ استعراض شامل لكافة التقييمات والآراء التي كتبها هذا المستخدم في أي مكان بالدليل، مع إمكانية تعديل نص التقييم أو حذفه فوراً.
        </div>

        ${reviews.length === 0 ? `
          <div style="text-align:center;padding:36px;color:rgba(255,255,255,0.6)">
            <div style="font-size:36px;margin-bottom:8px">💬</div>
            لم يقم هذا المستخدم بكتابة أي تقييمات أو تعليقات حتى الآن.
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto;padding-left:4px">
            ${reviews.map(r => {
              const stars = '⭐'.repeat(r.rating || 5);
              const dateStr = r.createdAt ? formatDate(r.createdAt) : '—';
              return `
                <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:8px">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                    <div>
                      <span style="font-size:11.5px;color:rgba(255,255,255,0.6)">علق في:</span>
                      <strong style="color:#38BDF8;font-size:14px;margin-right:4px">${escHtml(r.placeName || 'مكان بالدليل')}</strong>
                      <span style="font-size:11.5px;color:rgba(255,255,255,0.5);margin-right:8px">${dateStr}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px">
                      <span style="font-size:12px">${stars}</span>
                      <button class="btn btn-xs btn-user-review-edit" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" data-rating="${r.rating || 5}" data-comment="${escAttr(r.comment || '')}" style="background:#0EA5E9;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:11.5px;cursor:pointer">
                        ✏️ تعديل
                      </button>
                      <button class="btn btn-xs btn-user-review-delete" data-pid="${escAttr(r.placeId)}" data-rid="${escAttr(r.id)}" style="background:rgba(239,68,68,0.15);color:#EF4444;border:1px solid rgba(239,68,68,0.3);border-radius:6px;padding:4px 10px;font-size:11.5px;cursor:pointer">
                        🗑️ حذف
                      </button>
                    </div>
                  </div>

                  <div style="background:rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:10px 14px;font-size:13.5px;color:#FFFFFF;line-height:1.6">
                    ${escHtml(r.comment || 'بدون تعليق نصي')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `,
    buttons: [
      { label: 'إغلاق', type: 'ghost', closeOnClick: true }
    ]
  });

  const modalEl = document.querySelector('.modal-content') || document.body;

  // Edit Review
  modalEl.querySelectorAll('.btn-user-review-edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-pid');
      const rid = btn.getAttribute('data-rid');
      const rating = btn.getAttribute('data-rating');
      const currentComment = btn.getAttribute('data-comment') || '';

      const editModal = showModal({
        title: '✏️ تعديل التعليق',
        size: 'sm',
        content: `
          <form id="form-edit-user-single-review" style="display:flex;flex-direction:column;gap:12px" onsubmit="return false">
            <div class="form-group">
              <label class="form-label">التقييم بالنجوم:</label>
              <select id="input-edit-rev-rating" class="form-select">
                <option value="5" ${rating == 5 ? 'selected' : ''}>⭐⭐⭐⭐⭐ (5 نجوم)</option>
                <option value="4" ${rating == 4 ? 'selected' : ''}>⭐⭐⭐⭐ (4 نجوم)</option>
                <option value="3" ${rating == 3 ? 'selected' : ''}>⭐⭐⭐ (3 نجوم)</option>
                <option value="2" ${rating == 2 ? 'selected' : ''}>⭐⭐ (نجمتان)</option>
                <option value="1" ${rating == 1 ? 'selected' : ''}>⭐ (نجمة واحدة)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">نص التعليق:</label>
              <textarea id="input-edit-rev-comment" class="form-textarea" rows="4">${escHtml(currentComment)}</textarea>
            </div>
          </form>
        `,
        buttons: [
          {
            label: '💾 حفظ التعديل',
            type: 'primary',
            closeOnClick: false,
            onClick: async () => {
              const newRating = parseInt(document.getElementById('input-edit-rev-rating')?.value, 10) || 5;
              const newComment = document.getElementById('input-edit-rev-comment')?.value.trim() || '';
              try {
                await adminUpdateReview(pid, rid, { rating: newRating, comment: newComment });
                toast.success('تم تحديث التعليق بنجاح');
                editModal.close();
                modal.close();
                if (onDone) onDone();
              } catch (err) {
                toast.error(err.message || 'فشل تحديث التعليق');
              }
            }
          },
          { label: 'إلغاء', type: 'ghost', closeOnClick: true }
        ]
      });
    });
  });

  // Delete Review
  modalEl.querySelectorAll('.btn-user-review-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      const pid = btn.getAttribute('data-pid');
      const rid = btn.getAttribute('data-rid');
      const ok = await showConfirm({
        title: 'حذف التعليق',
        message: 'هل أنت متأكد من حذف هذا التعليق نهائياً؟'
      });
      if (ok) {
        try {
          await adminDeleteReview(pid, rid);
          toast.success('تم حذف التعليق بنجاح');
          modal.close();
          if (onDone) onDone();
        } catch (err) {
          toast.error('فشل حذف التعليق');
        }
      }
    });
  });
}

/**
 * Modal to Ban User & User IP Address
 */
function openAdminUserBanModal(user, onDone) {
  const defaultIp = user.clientIp || '';

  const modal = showModal({
    title: `🚫 حظر المستخدم وعنوان IP: ${escHtml(user.name || 'مستخدم')}`,
    size: 'md',
    content: `
      <form id="form-admin-ban-user-ip" style="display:flex;flex-direction:column;gap:14px" onsubmit="return false">
        <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:12px;padding:12px;font-size:13px;color:#FCA5A5;line-height:1.6">
          ⚠️ <strong>إجراء حاسم:</strong> حظر المستخدم يمنعه من تسجيل الدخول، وحظر عنوان IP يمنع جهازه وشبكته من فتح أي صفحة في الدليل نهائياً، مع شاشة حظر توضح سبب المخالفة.
        </div>

        <div class="form-group">
          <label class="form-label" style="font-weight:800">عنوان IP الخاص بالمستخدم:</label>
          <input type="text" id="input-ban-ip-address" class="form-input" value="${escAttr(defaultIp)}" placeholder="مثال: 197.35.120.44" style="direction:ltr;font-family:monospace;font-weight:700" />
          <div style="font-size:11.5px;color:rgba(255,255,255,0.5);margin-top:4px">
            ${defaultIp ? '✓ تم التقاط عنوان الـ IP تلقائياً من آخر تسجيل دخول' : 'لم يتم تسجيل IP تلقائياً، يمكنك إدخاله يدوياً'}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" style="font-weight:800">مدة الحظر:</label>
          <select id="select-ban-ip-duration" class="form-select">
            <option value="permanent">⛔ حظر نهائي ودائم (Permanent Ban)</option>
            <option value="365">عام كامل (365 يوم)</option>
            <option value="90">3 شهور (90 يوم)</option>
            <option value="30" selected>شهر واحد (30 يوم)</option>
            <option value="7">أسبوع واحد (7 أيام)</option>
            <option value="1">24 ساعة (يوم واحد)</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" style="font-weight:800">سبب الحظر (يظهر للمستخدم عند محاولة الدخول):</label>
          <input type="text" id="input-ban-ip-reason" class="form-input" value="مخالفة معايير وسياسات النشر على دليل المنزلة والمطرية الرقمي" required />
        </div>

        <div style="display:flex;gap:10px;flex-direction:column;background:rgba(255,255,255,0.03);padding:10px;border-radius:8px">
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#fff;cursor:pointer">
            <input type="checkbox" id="check-ban-user-account" checked />
            <span>إيقاف حساب المستخدم فوراً (${escHtml(user.email || user.name)})</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#fff;cursor:pointer">
            <input type="checkbox" id="check-ban-user-ip" checked />
            <span>حظر عنوان الـ IP والشبكة بالكامل في قاعدة البيانات</span>
          </label>
        </div>
      </form>
    `,
    buttons: [
      {
        label: '🚫 تنفيذ الحظر الصارم فوراً',
        type: 'danger',
        closeOnClick: false,
        onClick: async () => {
          const ip = document.getElementById('input-ban-ip-address')?.value.trim();
          const durationVal = document.getElementById('select-ban-ip-duration')?.value;
          const isPermanent = durationVal === 'permanent';
          const durationDays = isPermanent ? null : parseInt(durationVal, 10);
          const reason = document.getElementById('input-ban-ip-reason')?.value.trim() || 'مخالفة السياسات';
          const banAccount = document.getElementById('check-ban-user-account')?.checked;
          const banIp = document.getElementById('check-ban-user-ip')?.checked;

          if (banIp && !ip) {
            toast.warning('يرجى تحديد عنوان IP صالح للحظر، أو إلغاء تحديد خيار حظر الـ IP');
            return;
          }

          if (banIp && ip) {
            const currentIp = await getClientIp().catch(() => null);
            if (ip === currentIp || ip === '156.197.215.243') {
              toast.error('لا يمكن حظر عنوان IP الخاص بك أو بمالك المنصة حتى لا تفقد إمكانية الوصول إلى المنصة!');
              return;
            }
          }

          try {
            // 1. Suspend User Account
            if (banAccount) {
              await updateUserTurso(user.uid, { status: 'suspended' });
              await dbUpdate(`users/${user.uid}`, {
                status: 'suspended',
                suspendedAt: Date.now(),
                suspensionReason: reason
              }).catch(() => {});
              if (adminCache.users && adminCache.users[user.uid]) {
                adminCache.users[user.uid].status = 'suspended';
              }
            }

            // 2. Ban IP in bannedIPs
            if (banIp && ip) {
              await adminBanIp(ip, {
                reason,
                durationDays: durationDays || 30,
                isPermanent,
                bannedBy: _currentUser?.name || 'إدارة الدليل',
                userId: user.uid,
                userName: user.name || 'مستخدم'
              });
            }

            toast.success(`تم تنفيذ الحظر بنجاح!`);
            modal.close();
            if (onDone) onDone();
          } catch (err) {
            toast.error(err.message || 'فشلت عملية الحظر');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });
}

/**
 * Modal to View and Unban Banned IP Addresses
 */
function openAdminBannedIpsModal(bannedIpsList, onDone) {
  const modal = showModal({
    title: `🚫 سجل عناوين IP المحظورة (${bannedIpsList.length})`,
    size: 'lg',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div style="font-size:13px;color:rgba(255,255,255,0.7);background:rgba(255,255,255,0.05);padding:10px 14px;border-radius:10px">
          قائمة بجميع عناوين IP والأجهزة المحظورة من الوصول للمنصة. يمكنك إلغاء حظر أي عنوان بضغطة زر.
        </div>

        <!-- Add Manual IP Ban Input -->
        <div style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:12px;padding:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input type="text" id="input-manual-ban-ip" class="form-input" placeholder="أدخل عنوان IP لحظره يدوياً (مثال: 156.204.11.89)" style="flex:1;min-width:200px;direction:ltr;font-family:monospace;font-weight:700" />
          <input type="text" id="input-manual-ban-reason" class="form-input" placeholder="سبب الحظر" style="flex:1;min-width:180px" value="حظر إداري مباشر" />
          <button class="btn btn-sm btn-danger" id="btn-submit-manual-ip-ban" style="border-radius:8px;font-weight:800;white-space:nowrap">
            🚫 حظر هذا الـ IP
          </button>
        </div>

        ${bannedIpsList.length === 0 ? `
          <div style="text-align:center;padding:36px;color:rgba(255,255,255,0.5)">
            <div style="font-size:36px;margin-bottom:8px">🛡️</div>
            لا توجد أي عناوين IP محظورة حالياً. المنصة نظيفة تماماً!
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;max-height:55vh;overflow-y:auto;padding-left:4px">
            ${bannedIpsList.map(b => {
              const isPermanent = b.isPermanent;
              const dateStr = b.bannedAt ? formatDate(b.bannedAt) : '—';
              const untilStr = isPermanent ? 'حظر دائم' : (b.bannedUntil ? 'حتى ' + new Date(b.bannedUntil).toLocaleDateString('ar-EG') : '—');
              return `
                <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(239,68,68,0.2);border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                      <strong style="color:#EF4444;font-family:monospace;font-size:14px;direction:ltr">${escHtml(b.ip)}</strong>
                      <span class="badge ${isPermanent ? 'badge--rejected' : 'badge--warning'}" style="font-size:11px">
                        ${untilStr}
                      </span>
                      ${b.userName ? `<span style="font-size:11.5px;color:rgba(255,255,255,0.7)">المستخدم: ${escHtml(b.userName)}</span>` : ''}
                    </div>
                    <div style="font-size:12px;color:rgba(255,255,255,0.8);margin-top:4px">
                      السبب: ${escHtml(b.reason || 'مخالفة السياسة')}
                    </div>
                    <div style="font-size:11px;color:rgba(255,255,255,0.4);margin-top:2px">
                      تاريخ الحظر: ${dateStr} • بواسطة: ${escHtml(b.bannedBy || 'الإدارة')}
                    </div>
                  </div>

                  <div>
                    <button class="btn btn-xs btn-success btn-unban-ip-action" data-ip="${escAttr(b.ip)}" data-key="${escAttr(b.ipKey)}" style="border-radius:6px;font-weight:800;padding:5px 12px;font-size:12px">
                      ✓ إلغاء الحظر
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `,
    buttons: [
      { label: 'إغلاق', type: 'ghost', closeOnClick: true }
    ]
  });

  const modalEl = document.querySelector('.modal-content') || document.body;

  // Unban button
  modalEl.querySelectorAll('.btn-unban-ip-action').forEach(btn => {
    btn.addEventListener('click', async () => {
      const ip = btn.getAttribute('data-ip');
      const ipKey = btn.getAttribute('data-key');
      const ok = await showConfirm({
        title: 'إلغاء حظر الـ IP',
        message: `هل أنت متأكد من إلغاء الحظر عن عنوان IP (${ip}) والسماح له بدخول المنصة مجدداً؟`
      });
      if (ok) {
        try {
          await adminUnbanIp(ipKey || ip);
          toast.success(`تم إلغاء الحظر عن ${ip} بنجاح`);
          modal.close();
          if (onDone) onDone();
        } catch (err) {
          toast.error('فشل إلغاء الحظر');
        }
      }
    });
  });

  // Manual Ban Button
  modalEl.querySelector('#btn-submit-manual-ip-ban')?.addEventListener('click', async () => {
    const ip = modalEl.querySelector('#input-manual-ban-ip')?.value.trim();
    const reason = modalEl.querySelector('#input-manual-ban-reason')?.value.trim() || 'حظر إداري مباشر';
    if (!ip) {
      toast.warning('يرجى كتابة عنوان IP صالح');
      return;
    }
    try {
      await adminBanIp(ip, {
        reason,
        durationDays: 365,
        isPermanent: false,
        bannedBy: _currentUser?.name || 'إدارة الدليل'
      });
      toast.success(`تم حظر ${ip} بنجاح`);
      modal.close();
      if (onDone) onDone();
    } catch (err) {
      toast.error('فشل حظر عنوان الـ IP');
    }
  });
}

// ─────────────────────────────────────────────
//  6. Offers (إدارة العروض)
// ─────────────────────────────────────────────
async function renderAdminOffers($container) {
  if (!adminCache.offers) {
    adminCache.offers = (await dbGet('offers')) || {};
  }
  const offers = Object.entries(adminCache.offers || {}).map(([id, o]) => ({ ...o, _id: id }));

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="dashboard-header__title">إدارة العروض والخصومات (${offers.length})</h1>
          <div class="dashboard-header__subtitle">مشاهدة وتعديل واعتماد وحذف عروض وتخفيضات الأنشطة التجارية</div>
        </div>
      </div>

      <!-- Offers Search Filter -->
      <div class="filter-bar" style="margin-bottom:16px">
        <input type="search" id="admin-offers-search" class="form-input" placeholder="🔍 بحث بعنوان العرض أو اسم المكان..." style="max-width:380px;margin:0" />
      </div>

      <div class="dashboard-table-wrapper">
        <table class="dashboard-table">
          <thead>
            <tr>
              <th style="width:60px">الصورة</th>
              <th>العرض</th>
              <th>المكان</th>
              <th>السعر بعد الخصم</th>
              <th>السعر القديم</th>
              <th>الحالة</th>
              <th>إجراءات</th>
            </tr>
          </thead>
          <tbody id="admin-offers-tbody">
            ${renderAdminOffersTableRows(offers)}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('admin-offers-search')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const filtered = offers.filter(o => 
      !q ||
      (o.title || '').toLowerCase().includes(q) ||
      (o.placeName || '').toLowerCase().includes(q) ||
      (o.description || '').toLowerCase().includes(q)
    );
    const tbody = document.getElementById('admin-offers-tbody');
    if (tbody) tbody.innerHTML = renderAdminOffersTableRows(filtered);
  });
}

function renderAdminOffersTableRows(offers) {
  if (!offers.length) return '<tr><td colspan="7" class="text-center" style="padding:30px;color:var(--text-muted)">لا توجد عروض حالياً</td></tr>';

  return offers.map(o => {
    const img = o.imageUrl || './icons/icon-192x192.png';
    const isActive = o.status === 'active';

    return `
      <tr>
        <td>
          <img src="${escAttr(img)}" alt="${escAttr(o.title)}" style="width:44px;height:44px;object-fit:cover;border-radius:var(--radius-md);border:1px solid var(--border)" onerror="this.src='./icons/icon-192x192.png'" />
        </td>
        <td>
          <strong style="font-size:13.5px">${escHtml(o.title || '')}</strong>
          ${o.discount ? `<span class="badge badge--danger" style="margin-right:6px;font-size:10px;font-weight:700">خصم ${o.discount}%</span>` : ''}
          ${o.description ? `<div style="font-size:11.5px;color:var(--text-muted);max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px">${escHtml(o.description)}</div>` : ''}
        </td>
        <td>
          <a href="${getPlaceUrl(o.placeSlug || o.placeId)}" target="_blank" style="color:var(--primary);font-weight:600;display:inline-flex;align-items:center;gap:4px">
            ${escHtml(o.placeName || 'المكان')}
          </a>
        </td>
        <td><strong style="color:var(--accent);font-size:1.05rem">${o.newPrice || 0} ج.م</strong></td>
        <td>${o.oldPrice ? `<span style="text-decoration:line-through;color:var(--text-muted);font-size:12px">${o.oldPrice} ج.م</span>` : '<span class="text-muted">—</span>'}</td>
        <td>
          <span class="badge ${isActive ? 'badge--published' : 'badge--pending'}">${isActive ? '✓ نشط' : 'متوقف'}</span>
        </td>
        <td>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button class="btn btn-xs btn-outline" style="background:#EFF6FF;color:#1D4ED8;border-color:#BFDBFE" onclick="adminViewOfferAction('${escAttr(o._id)}')" title="مشاهدة تفاصيل العرض">
              ${ICONS.eye} مشاهدة
            </button>
            <button class="btn btn-xs btn-outline" style="background:#F0FDF4;color:#15803D;border-color:#BBF7D0" onclick="adminEditOfferAction('${escAttr(o._id)}')" title="تعديل بيانات العرض">
              ${ICONS.edit} تعديل
            </button>
            <button class="btn btn-xs btn-danger" onclick="deleteOfferAdmin('${escAttr(o._id)}')" title="حذف العرض">
              ${ICONS.trash}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ─────────────────────────────────────────────
//  7. Ads & Place Promotion (إدارة الإعلانات والترويج)
// ─────────────────────────────────────────────
async function renderAdminAds($container) {
  const [adsMap, placesMap, jobsRes, seekersRes] = await Promise.all([
    dbGet('ads', false),
    dbGet('places', false),
    api.get('/api/jobs?status=all').catch(() => ({ data: [] })),
    api.get('/api/job-seekers?status=all').catch(() => ({ data: [] }))
  ]);
  adminCache.ads = adsMap || {};
  adminCache.places = placesMap || {};

  const ads = Object.entries(adminCache.ads || {}).map(([id, a]) => ({ ...a, _id: id }));
  const wideStripAds = ads.filter(a => a.placement === 'wide_strip');
  const generalAds = ads.filter(a => a.placement !== 'wide_strip');
  const sponsoredPlaces = Object.entries(adminCache.places || {})
    .map(([id, p]) => ({ ...p, _id: id }))
    .filter(p => p.isSponsored || p.isFeatured || p.is_sponsored || p.is_featured || p.isPromoted);

  const featuredJobs = (jobsRes?.data || []).filter(j => j.isFeatured || j.is_featured);
  const featuredSeekers = (seekersRes?.data || []).filter(s => s.isFeatured || s.is_featured);

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header">
        <div>
          <h1 class="dashboard-header__title">إدارة الإعلانات وترويج الأماكن</h1>
          <div class="dashboard-header__subtitle">التحكم في شريط إعلانات الواجهة المربعة (1:1)، الأماكن المميزة، والبانرات الترويجية</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-warning" id="btn-add-wide-strip-ad" style="background:#F59E0B;color:#0F172A;font-weight:800;border:none;box-shadow:0 3px 12px rgba(245,158,11,0.3)">
            <span>✨</span> إضافة إعلان للشريط المربع (1:1)
          </button>
          <button class="btn btn-primary" id="btn-add-ad">
            ${ICONS.plus} إضافة إعلان عام / ترويج مكان
          </button>
        </div>
      </div>

      <!-- 1. Dedicated 1:1 Square Wide Strip Section (إعلانك هنا يحقق أهدافك) -->
      <div class="form-section" style="margin-bottom:24px;border:2px solid #F59E0B;border-radius:16px;background:var(--surface-1);box-shadow:0 4px 20px rgba(245,158,11,0.08)">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px">
          <div>
            <h2 class="form-section__title" style="color:#F59E0B;margin-bottom:4px;display:flex;align-items:center;gap:8px">
              <span>💎</span> شريط إعلانات الواجهة المربعة (1:1) — "إعلانك هنا يحقق أهدافك" (${wideStripAds.length})
            </h2>
            <div style="font-size:12.5px;color:var(--text-muted)">
              التحكم المنفصل بالكامل في صور ونسب وإعادة توجيه الشريط العلوي (1:1) مع تأثير اللمعان المتحرك والرابط المباشر
            </div>
          </div>
          <button class="btn btn-sm btn-warning" onclick="window.showAddWideStripAdModalAction()" style="background:#F59E0B;color:#0F172A;font-weight:700">
            + إضافة إعلان 1:1 جديد
          </button>
        </div>

        ${wideStripAds.length > 0 ? `
          <!-- Mini Live Preview of the Strip inside Admin Dashboard -->
          <div style="margin-bottom:16px;padding:14px;background:var(--surface-2);border-radius:12px;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
              <span style="font-size:12px;font-weight:800;color:var(--text-primary);display:inline-flex;align-items:center;gap:6px">
                <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#F59E0B;box-shadow:0 0 8px #F59E0B"></span>
                معاينة حية لشريط الإعلانات اللامع على الموقع:
              </span>
              <span style="font-size:11px;color:var(--text-muted)">نسبة 1:1 مربعة مع لمعان متحرك</span>
            </div>
            <div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:6px">
              ${wideStripAds.filter(a => a.isActive !== false).map((a, idx) => `
                <a href="${escAttr(a.link || '#')}" target="_blank" class="wide-ad-card" style="width:84px;height:84px;flex-shrink:0;aspect-ratio:1/1;border-radius:12px;position:relative;overflow:hidden;background:#0F172A;box-shadow:0 3px 12px rgba(0,0,0,0.12);border:1.5px solid rgba(245,158,11,0.5);display:block;--ad-index:${idx}">
                  <img src="${escAttr(a.imageUrl)}" alt="${escAttr(a.title || '')}" style="width:100%;height:100%;object-fit:cover" />
                  <span class="wide-ad-shimmer"></span>
                </a>
              `).join('')}
            </div>
          </div>
        ` : `
          <!-- Default Fallback Preview -->
          <div style="margin-bottom:16px;padding:14px;background:var(--surface-2);border-radius:12px;border:1.5px dashed rgba(245,158,11,0.5)">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
              <span style="font-size:12px;font-weight:800;color:var(--text-primary);display:inline-flex;align-items:center;gap:6px">
                <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#F59E0B"></span>
                المظهر الافتراضي الحالي على الموقع (عند عدم إضافة إعلانات مخصصة):
              </span>
              <a href="https://dalilmanzala.com/contact.html" target="_blank" style="font-size:11px;color:var(--primary);font-weight:700;text-decoration:underline">رابط التوجيه: اتصل بنا ↗</a>
            </div>
            <div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:6px">
              ${[0,1,2,3,4].map(idx => `
                <a href="https://dalilmanzala.com/contact.html" target="_blank" class="wide-ad-card" style="width:84px;height:84px;flex-shrink:0;aspect-ratio:1/1;border-radius:12px;position:relative;overflow:hidden;background:#0F172A;box-shadow:0 3px 12px rgba(0,0,0,0.12);border:1.5px solid rgba(245,158,11,0.5);display:block;--ad-index:${idx}">
                  <span class="wide-ad-badge" style="font-size:9px;padding:2px 6px">📢 أعلن هنا</span>
                  <img src="/assets/images/default-ad-square.webp" alt="مساحة إعلانية" style="width:100%;height:100%;object-fit:cover" />
                  <span class="wide-ad-shimmer"></span>
                </a>
              `).join('')}
            </div>
          </div>
        `}

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th style="width:70px">الصورة (1:1)</th>
                <th>العنوان / النشاط</th>
                <th>رابط التوجيه عند الضغط</th>
                <th>النقرات</th>
                <th>الحالة</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              ${wideStripAds.length === 0 ? `
                <tr>
                  <td colspan="6" class="text-center" style="padding:32px 14px">
                    <div style="width:68px;height:68px;aspect-ratio:1/1;border-radius:12px;overflow:hidden;margin:0 auto 12px;border:2px solid #F59E0B;box-shadow:0 4px 14px rgba(0,0,0,0.15)">
                      <img src="/assets/images/default-ad-square.webp" alt="مساحة إعلانية" style="width:100%;height:100%;object-fit:cover" />
                    </div>
                    <div style="font-weight:800;font-size:14px;color:var(--text-primary);margin-bottom:6px">يتم عرض الصورة الافتراضية "مساحة إعلانية - أعلن هنا" تلقائياً</div>
                    <div style="font-size:12px;color:var(--text-muted);max-width:540px;margin:0 auto 16px">
                      الرابط الافتراضي الحالي يوجّه الزوار مباشرة إلى صفحة التواصل: <strong>https://dalilmanzala.com/contact.html</strong>.<br>
                      اضغط على الزر بالأسفل إذا أردت رفع إعلان مخصص لعميل معين بصورة 1:1 ورابط مخصص.
                    </div>
                    <button class="btn btn-warning" onclick="window.showAddWideStripAdModalAction()" style="background:#F59E0B;color:#0F172A;font-weight:800">
                      ✨ إضافة إعلان مخصص للشريط المربع (1:1)
                    </button>
                  </td>
                </tr>
              ` : wideStripAds.map(a => `
                <tr>
                  <td>
                    <a href="${escAttr(a.imageUrl)}" target="_blank" title="عرض الصورة بالحجم الكامل"
                       style="display:block;width:52px;height:52px;aspect-ratio:1/1;border-radius:10px;overflow:hidden;border:1.5px solid #F59E0B;background:#0F172A;box-shadow:0 2px 8px rgba(0,0,0,0.12)">
                      <img src="${escAttr(a.imageUrl)}" alt="${escAttr(a.title || '')}" style="width:100%;height:100%;object-fit:cover" />
                    </a>
                  </td>
                  <td>
                    <strong style="font-size:13.5px">${escHtml(a.title || 'إعلان بدون عنوان')}</strong>
                    <div style="font-size:11px;color:var(--text-muted)">الأولوية: ${a.priority || 15}</div>
                  </td>
                  <td>
                    <div style="display:flex;align-items:center;gap:6px;max-width:280px">
                      <span class="truncate" style="font-size:12px;direction:ltr;color:var(--primary);font-weight:600">${escHtml(a.link || 'بدون رابط')}</span>
                      ${a.link ? `
                        <a href="${escAttr(a.link)}" target="_blank" rel="noopener" class="btn btn-xs btn-outline" style="padding:2px 7px" title="تجربة الرابط في نافذة جديدة">
                          🔗
                        </a>
                      ` : ''}
                    </div>
                  </td>
                  <td>
                    <span style="font-weight:800;color:var(--primary);font-size:13px">${a.clicks || 0}</span>
                  </td>
                  <td>
                    <button class="btn btn-xs ${a.isActive ? 'btn-success' : 'btn-ghost'}" onclick="window.toggleAdActiveAdmin('${escAttr(a.id || a._id)}', ${!a.isActive})" style="font-size:11px;padding:3px 9px;font-weight:700">
                      ${a.isActive ? '✓ نشط (مفعل)' : '⏸ متوقف'}
                    </button>
                  </td>
                  <td>
                    <div style="display:flex;align-items:center;gap:6px">
                      <button class="btn btn-xs btn-outline" onclick="window.editWideStripAdAdmin('${escAttr(a.id || a._id)}')">
                        ✏️ تعديل
                      </button>
                      <button class="btn btn-xs btn-danger" onclick="deleteAdAdmin('${escAttr(a.id || a._id)}')">
                        ${ICONS.trash} حذف
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 2. Sponsored Places Table -->
      <div class="form-section" style="margin-bottom:24px;border:1.5px solid #FF8C00">
        <h2 class="form-section__title" style="color:#FF8C00">
          <span>⭐</span> الأماكن المميزة كإعلانات مدفوعة في صدارة الصفحات (${sponsoredPlaces.length})
        </h2>
        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>المكان</th>
                <th>التصنيف</th>
                <th>المنطقة</th>
                <th>الأولوية في العرض</th>
                <th>إجراء</th>
              </tr>
            </thead>
            <tbody>
              ${sponsoredPlaces.length === 0 ? '<tr><td colspan="5" class="text-center">لا توجد أماكن معينة كإعلانات مدفوعة حالياً. اضغط على الزر بالأعلى لاختيار مكان.</td></tr>' : sponsoredPlaces.map(p => `
                <tr>
                  <td>
                    <strong>${escHtml(p.name)}</strong>
                    <div style="font-size:11px;color:var(--text-muted)">${p.phone || ''}</div>
                  </td>
                  <td>${escHtml(p.categoryId || 'عام')}</td>
                  <td>${escHtml(p.area || 'المنزلة')}</td>
                  <td>
                    <span class="badge-sponsored">⭐ الأولى في كل الصفحات</span>
                  </td>
                  <td>
                    <button class="btn btn-xs btn-danger" onclick="togglePlaceSponsored('${escAttr(p.id || p._id)}', false)">
                      ${ICONS.x} إلغاء الإعلان
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 2.5. Featured Spotlight Listings (Jobs, Seekers & Places) -->
      <div class="form-section" style="margin-bottom:24px;border:1.5px solid #F5A623;border-radius:14px;background:rgba(245,166,35,0.03)">
        <h2 class="form-section__title" style="color:#F5A623;display:flex;align-items:center;gap:8px">
          <span>🪙</span> إعلانات مميزة بذهبيات الدليل (الوظائف والكوادر والأنشطة) (${featuredJobs.length + featuredSeekers.length + sponsoredPlaces.length})
        </h2>
        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px">
          هذه الإعلانات تم تمييزها بأولوية الظهور في الموقع وصفحات الأماكن وتتبدل كل دقيقتين تلقائياً
        </div>
        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>نوع الإعلان</th>
                <th>العنوان / الاسم</th>
                <th>رقم التواصل</th>
                <th>تاريخ الانتهاء</th>
                <th>حالة التمييز</th>
                <th>معاينة</th>
              </tr>
            </thead>
            <tbody>
              ${(featuredJobs.length === 0 && featuredSeekers.length === 0 && sponsoredPlaces.length === 0) ? `
                <tr><td colspan="6" class="text-center" style="padding:24px">لا توجد إعلانات مميزة نشطة حالياً</td></tr>
              ` : `
                ${featuredJobs.map(j => {
                  const until = j.featuredUntil || j.featured_until;
                  const msLeft = until ? (until - Date.now()) : 0;
                  const daysLeft = msLeft > 0 ? Math.ceil(msLeft / 86400000) : 0;
                  return `
                    <tr>
                      <td><span class="badge" style="background:#0284C7;color:#fff;font-size:11px;font-weight:700">📢 وظيفة شاغرة</span></td>
                      <td><strong>${escHtml(j.title)}</strong><div style="font-size:11px;color:var(--text-muted)">${escHtml(j.company || '')}</div></td>
                      <td><span style="direction:ltr;font-family:monospace">${escHtml(j.phone || '-')}</span></td>
                      <td>${until ? `${new Date(until).toLocaleDateString('ar-EG')} (${daysLeft > 0 ? `${daysLeft} يوم متبقي` : 'منتهي'})` : 'دائم'}</td>
                      <td><span style="color:#F5A623;font-weight:800">⭐ مميز (صدارة)</span></td>
                      <td><a href="/jobs.html" target="_blank" class="btn btn-xs btn-outline">عرض ↗</a></td>
                    </tr>
                  `;
                }).join('')}
                ${featuredSeekers.map(s => {
                  const until = s.featuredUntil || s.featured_until;
                  const msLeft = until ? (until - Date.now()) : 0;
                  const daysLeft = msLeft > 0 ? Math.ceil(msLeft / 86400000) : 0;
                  return `
                    <tr>
                      <td><span class="badge" style="background:#10B981;color:#fff;font-size:11px;font-weight:700">💼 باحث عن عمل</span></td>
                      <td><strong>${escHtml(s.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${escHtml(s.profession || '')}</div></td>
                      <td><span style="direction:ltr;font-family:monospace">${escHtml(s.phone || '-')}</span></td>
                      <td>${until ? `${new Date(until).toLocaleDateString('ar-EG')} (${daysLeft > 0 ? `${daysLeft} يوم متبقي` : 'منتهي'})` : 'دائم'}</td>
                      <td><span style="color:#F5A623;font-weight:800">⭐ مميز (صدارة)</span></td>
                      <td><a href="/job-seekers.html" target="_blank" class="btn btn-xs btn-outline">عرض ↗</a></td>
                    </tr>
                  `;
                }).join('')}
                ${sponsoredPlaces.map(p => `
                  <tr>
                    <td><span class="badge" style="background:#F5A623;color:#0B1E30;font-size:11px;font-weight:800">📍 مكان تجاري</span></td>
                    <td><strong>${escHtml(p.name)}</strong></td>
                    <td><span style="direction:ltr;font-family:monospace">${escHtml(p.phone || '-')}</span></td>
                    <td>${(p.featuredUntil || p.featured_until) ? new Date(p.featuredUntil || p.featured_until).toLocaleDateString('ar-EG') : 'إعلان مدفوع'}</td>
                    <td><span style="color:#F5A623;font-weight:800">⭐ مميز (صدارة)</span></td>
                    <td><a href="${escAttr(getPlaceUrl(p.slug || p.id || p._id))}" target="_blank" class="btn btn-xs btn-outline">عرض ↗</a></td>
                  </tr>
                `).join('')}
              `}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Other General Banner Ads Table -->
      <div class="form-section">
        <h2 class="form-section__title">
          <span>${ICONS.megaphone}</span> البانرات الإعلانية العامة الأخرى (${generalAds.length})
        </h2>
        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>البانر</th>
                <th>العنوان</th>
                <th>الموضع</th>
                <th>النوع</th>
                <th>النقرات</th>
                <th>الحالة</th>
                <th>إجراء</th>
              </tr>
            </thead>
            <tbody>
              ${generalAds.length === 0 ? '<tr><td colspan="7" class="text-center">لا توجد بانرات إعلانية أخرى</td></tr>' : generalAds.map(a => `
                <tr>
                  <td>
                    ${a.imageUrl ? `<img src="${escAttr(a.imageUrl)}" style="height:36px;border-radius:4px;object-fit:cover" />` : 'نص'}
                  </td>
                  <td><strong>${escHtml(a.title || '')}</strong></td>
                  <td>${escHtml(a.placement || 'homepage')}</td>
                  <td>${a.placeId ? '<span class="chip chip--warning">مكان مميز</span>' : '<span class="chip chip--primary">بانر عام</span>'}</td>
                  <td>${a.clicks || 0}</td>
                  <td>${a.isActive ? '<span class="badge badge--published">نشط</span>' : '<span class="badge badge--pending">متوقف</span>'}</td>
                  <td>
                    <button class="btn btn-xs btn-danger" onclick="deleteAdAdmin('${escAttr(a.id || a._id)}')">${ICONS.trash} حذف</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-add-wide-strip-ad')?.addEventListener('click', () => {
    showAddWideStripAdModal(_currentUser, () => switchAdminSection('ads', false));
  });

  document.getElementById('btn-add-ad')?.addEventListener('click', () => {
    showAddAdModal(_currentUser, () => switchAdminSection('ads', false));
  });
}

function showAddAdModal(user, onDone) {
  const placesList = Object.entries(adminCache.places || {}).map(([id, p]) => ({ ...p, _id: id }));

  const modal = showModal({
    title: 'إضافة إعلان جديد / ترويج مكان',
    content: `
      <div class="form-group">
        <label class="form-label">نوع الإعلان <span class="required">*</span></label>
        <select id="ad-type-selector" class="form-select">
          <option value="place">⭐ ترويج مكان من الدليل (إعلان مدفوع يظهر أولاً)</option>
          <option value="banner">📢 بانر إعلاني مخصص (رابط وصورة خارجية)</option>
        </select>
      </div>

      <!-- Option 1: Promote Place -->
      <div id="ad-place-group" class="form-group">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <label class="form-label" style="margin:0;font-weight:700">اختر المكان لترويجه كإعلان مدفوع <span class="required">*</span></label>
          <span id="ad-place-match-count" style="font-size:11px;color:var(--text-muted)">${placesList.length} مكان متاح</span>
        </div>

        <!-- Fast Search Input -->
        <div style="position:relative;margin-bottom:8px">
          <input 
            type="search" 
            id="ad-place-search" 
            class="form-input" 
            placeholder="🔍 اكتب اسم المكان، التصنيف، المنطقة، أو رقم الهاتف للبحث السريع..." 
            autocomplete="off" 
            style="padding-right:34px;font-size:13px;border-radius:10px"
          />
          <span style="position:absolute;right:11px;top:50%;transform:translateY(-50%);font-size:15px;pointer-events:none">🔎</span>
        </div>

        <select id="ad-place-id" class="form-select" style="border-radius:10px;font-weight:600">
          <option value="">-- اختر المكان من القائمة (${placesList.length} مكان) --</option>
          ${placesList.map(p => `
            <option value="${escAttr(p._id)}" data-name="${escAttr(p.name)}" data-slug="${escAttr(p.slug)}" data-img="${escAttr(p.coverImageUrl || p.logoUrl || '')}" data-phone="${escAttr(p.phone || '')}" data-cat="${escAttr(p.categoryName || p.categoryId || '')}" data-area="${escAttr(p.area || 'المنزلة')}">
              ${escHtml(p.name)} (${escHtml(p.categoryName || p.categoryId || 'عام')} - ${escHtml(p.area || 'المنزلة')}) ${p.phone ? '📞 ' + escHtml(p.phone) : ''}
            </option>
          `).join('')}
        </select>

        <!-- Selected Place Preview Card -->
        <div id="ad-place-preview-card" style="display:none;margin-top:10px;padding:10px 14px;background:var(--surface-2);border:1.5px solid var(--border);border-radius:12px;align-items:center;gap:12px">
          <div class="place-preview-img" style="width:44px;height:44px;border-radius:8px;background:var(--primary-alpha);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;font-size:20px">
            🏢
          </div>
          <div style="flex:1;min-width:0">
            <div class="place-preview-name" style="font-weight:800;font-size:13.5px;color:var(--text-primary)" class="truncate">اسم المكان</div>
            <div class="place-preview-meta" style="font-size:11.5px;color:var(--text-muted)" class="truncate">التصنيف والمنطقة</div>
          </div>
          <span class="chip chip--warning" style="font-size:11px;padding:3px 8px;font-weight:700">ترويج كإعلان مدفوع ⭐</span>
        </div>

        <div style="margin-top:12px">
          <label class="form-label" style="font-weight:700">مدة الإعلان (بالأيام) <span class="required">*</span></label>
          <input type="number" id="ad-place-days" class="form-input" value="30" placeholder="عدد الأيام (مثال: 7 أو 30 أو 90)" style="border-radius:10px" />
        </div>
        <div class="form-hint" style="margin-top:6px">عند اختيار مكان، سيتم منحه شارة "إعلان مدفوع" وإعطائه الأولوية القصوى ليظهر أولاً في كل الصفحات حتى تاريخ انتهاء المدة المحددة.</div>
      </div>

      <!-- Option 2: Custom Banner Fields -->
      <div id="ad-custom-fields" style="display:none">
        <div class="form-group">
          <label class="form-label">عنوان الإعلان <span class="required">*</span></label>
          <input type="text" id="ad-title" class="form-input" placeholder="مثال: خصم 50% على جميع المأكولات" />
        </div>
        <div class="form-group">
          <label class="form-label">رابط التوجيه (URL)</label>
          <input type="url" id="ad-link" class="form-input" placeholder="https://..." style="direction:ltr" />
        </div>
        <div class="form-group">
          <label class="form-label">رابط صورة الإعلان (URL)</label>
          <input type="url" id="ad-img" class="form-input" style="direction:ltr" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">مكان الظهور</label>
        <select id="ad-placement" class="form-select">
          <option value="all">جميع الصفحات والتصنيفات (شامل)</option>
          <option value="homepage">الصفحة الرئيسية فقط</option>
          <option value="category">صفحات التصنيفات</option>
          <option value="sidebar">الشريط الجانبي</option>
        </select>
      </div>
    `,
    buttons: [
      {
        label: 'حفظ وتفعيل الإعلان',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const type = document.getElementById('ad-type-selector')?.value;
          const placement = document.getElementById('ad-placement')?.value || 'all';

          if (type === 'place') {
            const placeSelect = document.getElementById('ad-place-id');
            const placeId = placeSelect?.value;
            const opt = placeSelect?.selectedOptions[0];
            const daysNum = Number(document.getElementById('ad-place-days')?.value) || 30;

            if (!placeId) {
              toast.warning('يرجى اختيار المكان المراد ترويجه');
              return;
            }

            const placeName = opt?.dataset.name || 'مكان مميز';
            const placeSlug = opt?.dataset.slug || placeId;
            const placeImg = opt?.dataset.img || '';
            const expiresAt = Date.now() + (daysNum * 24 * 60 * 60 * 1000);

            try {
              // 1. Set Place as Sponsored in database
              await dbUpdate(`places/${placeId}`, {
                isSponsored: true,
                isFeatured: true,
                sponsoredAt: serverTimestamp(),
                sponsoredUntil: expiresAt
              });

              if (adminCache.places && adminCache.places[placeId]) {
                adminCache.places[placeId].isSponsored = true;
                adminCache.places[placeId].isFeatured = true;
                adminCache.places[placeId].sponsoredUntil = expiresAt;
              }

              // 2. Create Ad record
              const newAd = {
                title: `إعلان: ${placeName}`,
                placeId,
                link: `/place.html?slug=${placeSlug}`,
                imageUrl: placeImg,
                placement,
                priority: 10,
                isActive: true,
                startDate: Date.now(),
                endDate: expiresAt,
                clicks: 0,
                createdAt: serverTimestamp(),
                createdBy: user.uid
              };

              const ref = await dbPush('ads', newAd);
              if (adminCache.ads) adminCache.ads[ref.key] = newAd;

              toast.success(`تم تفعيل ترويج "${placeName}" كإعلان مدفوع يظهر أولاً في كل مكان ✓`);
              modal.close();
              onDone();
            } catch (err) {
              toast.error('فشلت العملية: ' + err.message);
            }
          } else {
            // Custom Banner
            const title = document.getElementById('ad-title')?.value.trim();
            const link = document.getElementById('ad-link')?.value.trim();
            const imageUrl = document.getElementById('ad-img')?.value.trim();

            if (!title) { toast.warning('يرجى كتابة عنوان الإعلان'); return; }

            try {
              const newAd = {
                title,
                link,
                imageUrl,
                placement,
                priority: 1,
                isActive: true,
                startDate: Date.now(),
                endDate: Date.now() + (30 * 24 * 60 * 60 * 1000),
                clicks: 0,
                createdAt: serverTimestamp(),
                createdBy: user.uid
              };
              const ref = await dbPush('ads', newAd);
              if (adminCache.ads) adminCache.ads[ref.key] = newAd;
              toast.success('تمت إضافة الإعلان بنجاح ✓');
              modal.close();
              onDone();
            } catch (e) {
              toast.error('فشل حفظ الإعلان');
            }
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });

  // Toggle dynamic form visibility
  document.getElementById('ad-type-selector')?.addEventListener('change', (e) => {
    const isPlace = e.target.value === 'place';
    const placeGroup = document.getElementById('ad-place-group');
    const customFields = document.getElementById('ad-custom-fields');
    if (placeGroup) placeGroup.style.display = isPlace ? 'block' : 'none';
    if (customFields) customFields.style.display = isPlace ? 'none' : 'block';
  });

  // Fast live search for places in Ad modal
  setupPlaceLiveSearch({
    searchInputId: 'ad-place-search',
    selectElementId: 'ad-place-id',
    matchCountId: 'ad-place-match-count',
    totalCount: placesList.length
  });
}

function showAddWideStripAdModal(user, onDone, adToEdit = null) {
  const isEditing = Boolean(adToEdit);
  const placesList = Object.entries(adminCache.places || {}).map(([id, p]) => ({ ...p, _id: id }));

  let currentImageUrl = adToEdit?.imageUrl || '';

  const modal = showModal({
    title: isEditing ? '✏️ تعديل إعلان الشريط المربع (1:1)' : '✨ إضافة إعلان جديد للشريط المربع (1:1)',
    size: 'md',
    content: `
      <div style="direction:rtl">
        <div style="background:rgba(245,158,11,0.08);border:1.5px solid rgba(245,158,11,0.3);border-radius:12px;padding:12px 14px;margin-bottom:16px;display:flex;align-items:center;gap:12px">
          <span style="font-size:26px">💎</span>
          <div style="font-size:12.5px;color:var(--text-primary);line-height:1.6">
            <strong>شريط إعلانات الواجهة المربعة (1:1) — "إعلانك هنا يحقق أهدافك"</strong><br>
            يمكنك تخصيص صورة مربعة (1:1) ورابط توجيه مباشر ينقل الزائر فور الضغط عليها، مع لمعان متحرك فاخر.
          </div>
        </div>

        <!-- 1. Image 1:1 Upload & Live Preview -->
        <div class="form-group" style="margin-bottom:18px">
          <label class="form-label" style="font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px">
            <span>🖼️</span> صورة الإعلان المربعة (1:1) <span class="required">*</span>
          </label>
          <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
            <!-- 1:1 Preview Box with Shimmer -->
            <div id="wsa-preview-container" style="position:relative;width:125px;height:125px;aspect-ratio:1/1;border-radius:14px;overflow:hidden;background:#0F172A;border:2.5px dashed #F59E0B;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 4px 14px rgba(0,0,0,0.15)">
              <img id="wsa-preview-img" src="${currentImageUrl || ''}" style="${currentImageUrl ? 'display:block;' : 'display:none;'}width:100%;height:100%;object-fit:cover" />
              <div id="wsa-preview-placeholder" style="${currentImageUrl ? 'display:none;' : 'display:flex;'}flex-direction:column;align-items:center;justify-content:center;color:#94A3B8;text-align:center;padding:8px">
                <span style="font-size:30px">📐</span>
                <span style="font-size:11px;font-weight:800;margin-top:2px">نسبة 1:1</span>
              </div>
              <span class="wide-ad-shimmer" style="position:absolute;top:-80%;left:-100%;width:65%;height:260%;background:linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,0.7) 50%,rgba(255,255,255,0) 100%);transform:rotate(26deg);animation:wideAdShine 3.6s infinite;pointer-events:none"></span>
            </div>

            <!-- Upload / URL Input -->
            <div style="flex:1;min-width:210px">
              <label class="btn btn-warning btn-sm" style="cursor:pointer;display:inline-flex;align-items:center;gap:8px;font-weight:700;margin-bottom:8px;background:#F59E0B;color:#0F172A;border:none">
                <span>📁</span> رفع صورة مربعة من الجهاز (R2)
                <input type="file" id="wsa-file-input" accept="image/jpeg,image/png,image/webp" style="display:none" />
              </label>
              <div id="wsa-upload-status" style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px">
                سيتم تحويل الصورة تلقائياً لـ WebP خفيفة وفائقة السرعة
              </div>

              <div style="margin-top:6px">
                <label class="form-label" style="font-size:11px;color:var(--text-muted);margin-bottom:3px">أو الصق رابط صورة مباشر (URL):</label>
                <input type="url" id="wsa-img-url-input" class="form-input" placeholder="https://..." value="${escAttr(currentImageUrl)}" style="direction:ltr;font-size:12px;padding:7px 10px;border-radius:8px" />
              </div>
            </div>
          </div>
        </div>

        <!-- 2. Target Link -->
        <div class="form-group" style="margin-bottom:18px">
          <label class="form-label" style="font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px">
            <span>🔗</span> رابط التوجيه عند الضغط على الصورة <span class="required">*</span>
          </label>
          <div style="margin-bottom:8px">
            <select id="wsa-quick-place-select" class="form-select" style="font-size:12.5px;border-radius:8px;font-weight:600">
              <option value="">-- أو اختر مكاناً من الدليل للربط به تلقائياً --</option>
              ${placesList.map(p => `
                <option value="/place.html?slug=${escAttr(p.slug || p._id)}" data-name="${escAttr(p.name)}" data-img="${escAttr(p.coverImageUrl || p.logoUrl || '')}">
                  🏢 ${escHtml(p.name)} (${escHtml(p.categoryName || p.categoryId || 'عام')} - ${escHtml(p.area || 'المنزلة')})
                </option>
              `).join('')}
            </select>
          </div>
          <input type="text" id="wsa-link-input" class="form-input" placeholder="مثال: /place.html?slug=... أو https://wa.me/2010... أو رابط صفحة فيسبوك" value="${escAttr(adToEdit?.link || '')}" style="direction:ltr;font-weight:600;font-size:13px" />
          <div class="form-hint" style="font-size:11px;margin-top:4px">
            يمكنك كتابة رابط صفحة المكان أو أي رابط خارجي (موقع، فيسبوك، واتساب، متجر). سيفتح مباشرة عند الضغط.
          </div>
        </div>

        <!-- 3. Title / Alt text -->
        <div class="form-group" style="margin-bottom:18px">
          <label class="form-label" style="font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px">
            <span>📝</span> عنوان الإعلان / اسم النشاط <span class="required">*</span>
          </label>
          <input type="text" id="wsa-title-input" class="form-input" placeholder="مثال: سنتر الغضبان للملابس الجاهزة" value="${escAttr(adToEdit?.title || '')}" />
        </div>

        <!-- 4. Duration & Status & Priority -->
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:12px">
          <div>
            <label class="form-label" style="font-weight:700;font-size:12px">المدة (بالأيام)</label>
            <input type="number" id="wsa-days-input" class="form-input" value="${adToEdit?.endDate ? Math.max(1, Math.round((adToEdit.endDate - Date.now()) / (24*3600*1000))) : 30}" min="1" max="365" />
          </div>
          <div>
            <label class="form-label" style="font-weight:700;font-size:12px">الترتيب / الأولوية</label>
            <input type="number" id="wsa-priority-input" class="form-input" value="${adToEdit?.priority || 20}" min="1" max="100" />
          </div>
          <div>
            <label class="form-label" style="font-weight:700;font-size:12px">الحالة</label>
            <select id="wsa-status-input" class="form-select">
              <option value="1" ${adToEdit && !adToEdit.isActive ? '' : 'selected'}>✓ نشط ومفعل</option>
              <option value="0" ${adToEdit && !adToEdit.isActive ? 'selected' : ''}>⏸ متوقف مؤقتاً</option>
            </select>
          </div>
        </div>
      </div>
    `,
    buttons: [
      {
        label: isEditing ? 'حفظ التعديلات' : 'إضافة وتفعيل الإعلان',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const title = document.getElementById('wsa-title-input')?.value.trim();
          const link = document.getElementById('wsa-link-input')?.value.trim();
          const imageUrl = currentImageUrl || document.getElementById('wsa-img-url-input')?.value.trim();
          const daysNum = Number(document.getElementById('wsa-days-input')?.value) || 30;
          const priority = Number(document.getElementById('wsa-priority-input')?.value) || 20;
          const isActive = document.getElementById('wsa-status-input')?.value === '1';

          if (!imageUrl) {
            toast.warning('يرجى اختيار أو رفع صورة مربعة (1:1) للإعلان');
            return;
          }
          if (!link) {
            toast.warning('يرجى تحديد رابط التوجيه عند الضغط على الصورة');
            return;
          }
          if (!title) {
            toast.warning('يرجى كتابة عنوان أو اسم الإعلان');
            return;
          }

          try {
            const adData = {
              id: adToEdit?.id || adToEdit?._id || `ad_strip_${Date.now()}`,
              title,
              link,
              imageUrl,
              placement: 'wide_strip',
              priority,
              isActive,
              startDate: isEditing && adToEdit?.startDate ? adToEdit.startDate : Date.now(),
              endDate: Date.now() + (daysNum * 24 * 60 * 60 * 1000),
              clicks: adToEdit?.clicks || 0,
              createdAt: adToEdit?.createdAt || serverTimestamp(),
              createdBy: user?.uid || 'admin'
            };

            const res = await dbPush('ads', adData);
            const savedId = res?.id || res?.key || adData.id;
            adData.id = savedId;
            adData._id = savedId;

            if (adminCache.ads) {
              adminCache.ads[savedId] = adData;
            }

            toast.success(isEditing ? 'تم تحديث إعلان الشريط المربع بنجاح ✓' : 'تمت إضافة إعلان الشريط المربع بنجاح ✓');
            modal.close();
            onDone();
          } catch (err) {
            console.error('[showAddWideStripAdModal] Save error:', err);
            toast.error('فشل حفظ الإعلان: ' + (err?.message || 'خطأ غير متوقع'));
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });

  // Wire up File Upload & Live 1:1 Preview
  const fileInput = document.getElementById('wsa-file-input');
  const imgUrlInput = document.getElementById('wsa-img-url-input');
  const previewImg = document.getElementById('wsa-preview-img');
  const placeholder = document.getElementById('wsa-preview-placeholder');
  const statusEl = document.getElementById('wsa-upload-status');
  const placeSelect = document.getElementById('wsa-quick-place-select');
  const linkInput = document.getElementById('wsa-link-input');
  const titleInput = document.getElementById('wsa-title-input');

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Show instant local preview
    try {
      const localUrl = URL.createObjectURL(file);
      previewImg.src = localUrl;
      previewImg.style.display = 'block';
      placeholder.style.display = 'none';
    } catch (_) {}

    statusEl.textContent = '⏳ جاري رفع الصورة إلى التخزين السحابي (R2)...';
    statusEl.style.color = 'var(--primary)';

    try {
      const uploadRes = await uploadImage(file, 'ads');
      currentImageUrl = uploadRes.url;
      if (imgUrlInput) imgUrlInput.value = uploadRes.url;
      statusEl.textContent = '✓ تم رفع الصورة المربعة بنجاح وجاهزة للعرض';
      statusEl.style.color = '#10B981';
      toast.success('تم رفع الصورة بنجاح ✓');
    } catch (err) {
      console.error('[WideStripAd] Upload error:', err);
      statusEl.textContent = 'فشل الرفع: ' + (err?.message || 'خطأ في الاتصال');
      statusEl.style.color = '#EF4444';
      toast.error('تعذر رفع الصورة: ' + (err?.message || ''));
    }
  });

  imgUrlInput?.addEventListener('input', () => {
    const val = imgUrlInput.value.trim();
    currentImageUrl = val;
    if (val) {
      previewImg.src = val;
      previewImg.style.display = 'block';
      placeholder.style.display = 'none';
    } else {
      previewImg.style.display = 'none';
      placeholder.style.display = 'flex';
    }
  });

  placeSelect?.addEventListener('change', () => {
    const opt = placeSelect.selectedOptions?.[0];
    if (placeSelect.value) {
      linkInput.value = placeSelect.value;
      if (!titleInput.value) {
        titleInput.value = opt?.dataset.name || '';
      }
      if (!currentImageUrl && opt?.dataset.img) {
        currentImageUrl = opt.dataset.img;
        if (imgUrlInput) imgUrlInput.value = opt.dataset.img;
        previewImg.src = opt.dataset.img;
        previewImg.style.display = 'block';
        placeholder.style.display = 'none';
      }
    }
  });
}

// ─────────────────────────────────────────────
//  8. Settings
// ─────────────────────────────────────────────
async function renderAdminSettings($container) {
  if (!adminCache.settings) {
    adminCache.settings = (await getSettings()) || {};
  }
  const settings = adminCache.settings;

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header">
        <div>
          <h1 class="dashboard-header__title">إعدادات المنصة الشاملة</h1>
          <div class="dashboard-header__subtitle">تحكم كامل في نصوص وروابط وحدود المنصة دون الحاجة لتعديل الكود</div>
        </div>
      </div>

      <form id="admin-settings-form">
        <!-- General & Branding -->
        <div class="form-section">
          <h2 class="form-section__title"><span>${ICONS.globe}</span> الهوية العامة</h2>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">اسم الموقع</label>
              <input type="text" id="s-site-name" class="form-input" value="${escAttr(settings.general?.siteName || 'المنزلة وناسها')}" />
            </div>
            <div class="form-group">
              <label class="form-label">اللون الرئيسي (Primary Color Hex)</label>
              <input type="color" id="s-color" class="form-input" style="height:48px;padding:4px" value="${escAttr(settings.general?.primaryColor || '#1B4F72')}" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">وصف الموقع (Tagline)</label>
            <input type="text" id="s-desc" class="form-input" value="${escAttr(settings.general?.siteDescription || 'دليل المنزلة والمطرية الرقمي — الأماكن، المحلات، الأطباء، العروض، والخدمات')}" />
          </div>
        </div>

        <!-- WhatsApp & Contact -->
        <div class="form-section">
          <h2 class="form-section__title"><span>${ICONS.megaphone}</span> واتساب والتواصل مع الإدارة</h2>
          <div class="form-group">
            <label class="form-label">رابط واتساب الإدارة لطلب التوثيق <span class="required">*</span></label>
            <input type="url" id="s-wa-link" class="form-input" style="direction:ltr;text-align:left" value="${escAttr(settings.contact?.whatsappLink || 'https://wa.me/201000000000')}" />
            <div class="form-hint">هذا الرابط يُفتح عند ضغط صاحب المكان على "طلب التوثيق عبر WhatsApp"</div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">بريد الدعم الفني</label>
              <input type="email" id="s-email" class="form-input" style="direction:ltr;text-align:left" value="${escAttr(settings.contact?.email || 'info@elmanzala.com')}" />
            </div>
            <div class="form-group">
              <label class="form-label">رابط فيسبوك المنصة</label>
              <input type="url" id="s-fb" class="form-input" style="direction:ltr;text-align:left" value="${escAttr(settings.social?.facebook || '')}" />
            </div>
          </div>
        </div>

        <!-- Telegram Bot Notifications Settings -->
        <div class="form-section" style="border:1px solid rgba(0, 136, 204, 0.3);background:rgba(0, 136, 204, 0.03)">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:var(--space-3)">
            <h2 class="form-section__title" style="margin-bottom:0;color:#0088cc">
              <span>✈️</span> إعدادات بوت تليجرام للإشعارات الفورية
            </h2>
            <span class="badge" style="background:#0088cc;color:#fff;font-size:11px">Telegram Bot Engine</span>
          </div>

          <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:var(--space-3);line-height:1.6">
            يقوم البوت بإرسال إشعارات فورية للإدارة عند إضافة أماكن جديدة، طلبات التوثيق، التعليقات الجديدة، بلاغات الإساءة، ورسائل تواصل معنا، مع إمكانية التوثيق والرفض بضغطة زر من تليجرام مباشرة.
          </p>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">توكن البوت (Bot Token من @BotFather)</label>
              <input type="text" id="s-tg-token" class="form-input" placeholder="مثال: 123456789:ABCdefGHIjklMNOpqrSTUvwxYZ" style="direction:ltr;text-align:left" value="${escAttr(settings.telegram?.botToken || '')}" />
              <div class="form-hint">احصل عليه مجاناً عبر فتح محادثة مع @BotFather في تليجرام وإنشاء بوت.</div>
            </div>

            <div class="form-group">
              <label class="form-label">معرف شات الإدارة (Admin Chat ID)</label>
              <input type="text" id="s-tg-chat-id" class="form-input" placeholder="مثال: 123456789" style="direction:ltr;text-align:left" value="${escAttr(settings.telegram?.adminChatId || '')}" />
              <div class="form-hint">احصل على معرف حسابك الشخصي عبر مراسلة @userinfobot في تليجرام.</div>
            </div>
          </div>

          <!-- Telegram Action Buttons -->
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:var(--space-2)">
            <button type="button" class="btn btn-sm btn-secondary" id="btn-tg-test-notify" style="background:#0088cc;color:#fff;border-color:#0088cc">
              <span>🔔</span> إرسال رسالة تجريبية وفحص الاتصال
            </button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-tg-set-webhook">
              <span>🔗</span> إعادة ربط الويب هوك (Set Webhook)
            </button>
          </div>
          <div id="tg-test-status" style="display:none;margin-top:10px;font-size:12.5px;padding:8px 12px;border-radius:var(--radius-md)"></div>
        </div>

        <!-- Limits -->
        <div class="form-section">
          <h2 class="form-section__title"><span>${ICONS.cog}</span> حدود العروض والمنتجات</h2>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">عروض المكان الموثق (يومياً)</label>
              <input type="number" id="s-lim-off-ver" class="form-input" value="${settings.limits?.offersVerified || 3}" />
            </div>
            <div class="form-group">
              <label class="form-label">عروض المكان غير الموثق (يومياً)</label>
              <input type="number" id="s-lim-off-unver" class="form-input" value="${settings.limits?.offersUnverified || 1}" />
            </div>
            <div class="form-group">
              <label class="form-label">الحد الأقصى للمنتجات للموثق</label>
              <input type="number" id="s-lim-prod-ver" class="form-input" value="${settings.limits?.productsVerified || 350}" />
            </div>
          </div>
        </div>

        <div style="padding-bottom:var(--space-8)">
          <button type="submit" class="btn btn-primary btn-lg" id="btn-save-settings">
            ${ICONS.check} حفظ جميع الإعدادات
          </button>
        </div>
      </form>
    </div>
  `;

  // Telegram Test Notification Handler
  document.getElementById('btn-tg-test-notify')?.addEventListener('click', async () => {
    const token = document.getElementById('s-tg-token')?.value.trim();
    const chatId = document.getElementById('s-tg-chat-id')?.value.trim();
    const statusBox = document.getElementById('tg-test-status');

    if (!token || !chatId) {
      toast.warning('يرجى كتابة توكن البوت ومعرف الشات أولاً');
      return;
    }

    const btn = document.getElementById('btn-tg-test-notify');
    btn.classList.add('loading');
    btn.disabled = true;

    try {
      // 1. Direct Telegram API call from browser
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `🎉 *مرحباً بك في نظام إشعارات المنزلة وناسها!*\n\n✅ تم اختبار الاتصال ببوت تليجرام بنجاح وهو يعمل الآن بكفاءة 100% لاستقبال جميع إشعارات المنصة.\n\n⏰ الوقت: ${new Date().toLocaleTimeString('ar-EG')}`,
          parse_mode: 'Markdown'
        })
      });

      const data = await res.json();
      if (data.ok) {
        toast.success('تم إرسال الرسالة التجريبية إلى تليجرام بنجاح! تفقد هاتفك 📱');
        if (statusBox) {
          statusBox.style.display = 'block';
          statusBox.style.background = 'rgba(16, 185, 129, 0.1)';
          statusBox.style.color = '#059669';
          statusBox.style.border = '1px solid rgba(16, 185, 129, 0.3)';
          statusBox.innerHTML = '✅ <strong>الاتصال ناجح:</strong> تم إرسال الرسالة إلى تليجرام وتأكيد جاهزية البوت.';
        }
      } else {
        throw new Error(data.description || 'فشل الاتصال بتليجرام');
      }
    } catch (err) {
      toast.error('خطأ: ' + err.message);
      if (statusBox) {
        statusBox.style.display = 'block';
        statusBox.style.background = 'rgba(239, 68, 68, 0.1)';
        statusBox.style.color = '#dc2626';
        statusBox.style.border = '1px solid rgba(239, 68, 68, 0.3)';
        statusBox.innerHTML = `❌ <strong>فشل الاتصال:</strong> ${escHtml(err.message)}<br><small>تأكد من صحة التوكن ومن أنك قمت ببدء المحادثة مع البوت عبر الضغط على Start.</small>`;
      }
    } finally {
      btn.classList.remove('loading');
      btn.disabled = false;
    }
  });

  // Telegram Set Webhook Handler
  document.getElementById('btn-tg-set-webhook')?.addEventListener('click', async () => {
    const token = document.getElementById('s-tg-token')?.value.trim();
    if (!token) {
      toast.warning('اكتب توكن البوت أولاً');
      return;
    }

    try {
      const webhookUrl = `https://dalilmanzala.com/api/telegram/webhook`;
      const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(webhookUrl)}`);
      const data = await res.json();
      if (data.ok) {
        toast.success('تم ربط الـ Webhook مع سيرفر المنصة بنجاح 🔗');
      } else {
        throw new Error(data.description || 'فشل ضبط الويب هوك');
      }
    } catch (err) {
      toast.error('خطأ: ' + err.message);
    }
  });

  document.getElementById('admin-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-save-settings');
    btn.classList.add('loading');
    btn.disabled = true;

    try {
      const updates = {
        'general/siteName': document.getElementById('s-site-name').value,
        'general/primaryColor': document.getElementById('s-color').value,
        'general/siteDescription': document.getElementById('s-desc').value,
        'contact/whatsappLink': document.getElementById('s-wa-link').value,
        'contact/email': document.getElementById('s-email').value,
        'social/facebook': document.getElementById('s-fb').value,
        'telegram/botToken': (document.getElementById('s-tg-token')?.value || '').trim(),
        'telegram/adminChatId': (document.getElementById('s-tg-chat-id')?.value || '').trim(),
        'limits/offersVerified': Number(document.getElementById('s-lim-off-ver').value) || 3,
        'limits/offersUnverified': Number(document.getElementById('s-lim-off-unver').value) || 1,
        'limits/productsVerified': Number(document.getElementById('s-lim-prod-ver').value) || 350,
      };

      const fullSettings = {
        general: {
          siteName: document.getElementById('s-site-name')?.value || 'المنزلة وناسها',
          primaryColor: document.getElementById('s-color')?.value || '#1B4F72',
          siteDescription: document.getElementById('s-desc')?.value || ''
        },
        contact: {
          whatsappLink: document.getElementById('s-wa-link')?.value || '',
          email: document.getElementById('s-email')?.value || ''
        },
        social: {
          facebook: document.getElementById('s-fb')?.value || ''
        },
        telegram: {
          botToken: (document.getElementById('s-tg-token')?.value || '').trim(),
          adminChatId: (document.getElementById('s-tg-chat-id')?.value || '').trim()
        },
        limits: {
          offersVerified: Number(document.getElementById('s-lim-off-ver')?.value) || 3,
          offersUnverified: Number(document.getElementById('s-lim-off-unver')?.value) || 1,
          productsVerified: Number(document.getElementById('s-lim-prod-ver')?.value) || 350
        }
      };

      await updateSettings(fullSettings);
      await dbUpdate('settings', updates).catch(() => {});
      adminCache.settings = fullSettings;
      if (updates['telegram/botToken'] && updates['telegram/adminChatId']) {
        localStorage.setItem('manzala_telegram_bot_config', JSON.stringify({
          botToken: updates['telegram/botToken'],
          chatId: updates['telegram/adminChatId']
        }));
      }
      toast.success('تم حفظ إعدادات المنصة بنجاح! ✓');
    } catch (err) {
      toast.error('فشل حفظ الإعدادات: ' + err.message);
    } finally {
      btn.classList.remove('loading');
      btn.disabled = false;
    }
  });
}

// ─────────────────────────────────────────────
//  Reactive Global Action Handlers (Instant UI updates)
// ─────────────────────────────────────────────

if (typeof window !== 'undefined') {
window.togglePlaceSponsored = async (placeId, newStatus) => {
  const cleanPlaceId = String(placeId || '').trim();
  if (!cleanPlaceId) return;
  try {
    const updates = {
      isSponsored: !!newStatus,
      is_sponsored: newStatus ? 1 : 0,
      isFeatured: !!newStatus,
      is_featured: newStatus ? 1 : 0,
      sponsoredAt: newStatus ? Date.now() : null,
      sponsoredUntil: null,
      sponsored_until: null
    };

    if (newStatus) {
      const days = prompt('كم عدد أيام استمرار هذا الإعلان؟\n(اكتب عدد الأيام مثل: 7 أو 15 أو 30 أو 90، أو اتركه فارغاً ليكون إعلان دائم)', '30');
      if (days === null) return; // User cancelled

      if (days.trim() !== '' && !isNaN(days) && Number(days) > 0) {
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + Number(days));
        updates.sponsoredUntil = expiresAt.getTime();
        updates.sponsored_until = expiresAt.getTime();
      }
    }

    let placeData = (adminCache.places && adminCache.places[cleanPlaceId])
      ? { ...adminCache.places[cleanPlaceId] }
      : (await getPlace(cleanPlaceId).catch(() => null)) || {};

    Object.assign(placeData, updates, { id: cleanPlaceId });

    await syncPlaceToWorkerTurso(cleanPlaceId, placeData);
    await invalidateLocalPlaceCache(cleanPlaceId, placeData.slug);

    if (adminCache.places && adminCache.places[cleanPlaceId]) {
      Object.assign(adminCache.places[cleanPlaceId], updates);
    }

    // If un-sponsoring, remove matching ads from adminCache.ads and Turso ads table
    if (!newStatus) {
      if (adminCache.ads) {
        for (const [k, ad] of Object.entries(adminCache.ads)) {
          if (ad?.placeId === cleanPlaceId || ad?.place_id === cleanPlaceId || ad?.id === cleanPlaceId || k === cleanPlaceId || k === `ad_${cleanPlaceId}`) {
            delete adminCache.ads[k];
          }
        }
      }
      try {
        await tursoFetch(`/api/ads?id=${encodeURIComponent(cleanPlaceId)}`, { method: 'DELETE' });
      } catch (_) {}
    }

    toast.success(newStatus ? 'تم ترويج المكان وتحديد مدة الإعلان بنجاح ⭐' : 'تم إلغاء ترويج المكان بنجاح ✓');
    if (typeof switchAdminSection === 'function') {
      switchAdminSection(_currentSection || 'ads', false);
    }
  } catch (err) {
    console.error('[togglePlaceSponsored] Error:', err);
    toast.error('فشلت العملية: ' + (err?.message || 'خطأ غير معروف'));
  }
};

window.savePlaceTrustScore = async (placeId, score) => {
  const value = Number(score);
  if (!Number.isFinite(value) || value < 0 || value > 100) { toast.warning('نسبة الثقة يجب أن تكون بين 0 و100'); return; }
  const trustScore = Math.round(value);
  try {
    let placeData = adminCache.places ? adminCache.places[placeId] : null;
    if (!placeData) placeData = await getPlace(placeId).catch(() => null);
    const updates = { trustScore, trust_score: trustScore, updatedAt: Date.now() };
    await syncPlaceToWorkerTurso(placeId, { ...(placeData || { id: placeId }), ...updates });
    await invalidateLocalPlaceCache(placeId, placeData?.slug);
    if (adminCache.places?.[placeId]) Object.assign(adminCache.places[placeId], updates);
    toast.success('تم حفظ نسبة الثقة: ' + trustScore + '/100 ✓');
    if (typeof switchAdminSection === 'function') switchAdminSection(_currentSection, false);
  } catch (err) {
    console.error('[Admin] Trust score update error:', err);
    toast.error('فشل حفظ نسبة الثقة: ' + (err?.message || 'خطأ غير متوقع'));
  }
};
window.togglePlaceVerification = async (placeId, status) => {
  try {
    const updates = {
      isVerified: Boolean(status),
      verificationStatus: status ? 'verified' : 'unverified',
      verifiedAt: status ? Date.now() : null
    };

    let placeData = adminCache.places ? adminCache.places[placeId] : null;
    if (!placeData) {
      try {
        placeData = await getPlace(placeId);
      } catch (_) {}
    }

    if (placeData) {
      Object.assign(placeData, updates);
    } else {
      placeData = { id: placeId, ...updates };
    }

    await syncPlaceToWorkerTurso(placeId, placeData);
    await dbUpdate(`places/${placeId}`, updates).catch(() => {});
    await invalidateLocalPlaceCache(placeId, placeData?.slug);

    if (adminCache.places && adminCache.places[placeId]) {
      Object.assign(adminCache.places[placeId], updates);
    }

    if (status && placeData) {
      broadcastPlaceVerifiedNotification(placeData).catch(() => {});
    }

    toast.success(status ? 'تم توثيق المكان وتفعيل العلامة المعتمدة وإرسال إشعار لكافة المستخدمين ✓' : 'تم إلغاء التوثيق');
    if (typeof switchAdminSection === 'function' && typeof _currentSection !== 'undefined') {
      switchAdminSection(_currentSection, false);
    }
  } catch (err) {
    console.error('[Admin] Verification toggle error:', err);
    toast.error('فشلت العملية: ' + (err?.message || 'حدث خطأ غير متوقع في الخادم'));
  }
};

window.transferPlaceOwnershipAdmin = async (placeId) => {
  let place = adminCache.places ? adminCache.places[placeId] : null;
  if (!place && adminCache.places) {
    place = Object.values(adminCache.places).find(p => p && (p._id === placeId || p.id === placeId));
  }
  // Always prefer the authoritative Turso record over the admin UI cache.
  // The cache can be stale and may not include newly edited phone fields.
  try {
    const fresh = await getAdminPlacesTurso({ limit: 1000 });
    const freshPlace = fresh?.[placeId] || Object.values(fresh || {}).find(p =>
      p && String(p.id || p._id || p._key) === String(placeId)
    );
    if (freshPlace) place = freshPlace;
  } catch (err) {
    console.warn('[editPlaceAdmin] Could not refresh place from Turso; using cache:', err?.message || err);
  }
  if (!place) place = await dbGet(`places/${placeId}`);
  if (!place) {
    toast.error('لم يتم العثور على بيانات المكان');
    return;
  }

  if (!adminCache.users) {
    adminCache.users = (await dbGet('users')) || {};
  }
  const users = Object.entries(adminCache.users || {}).map(([uid, u]) => ({
    uid: u.uid || uid,
    displayName: u.displayName || u.name || 'مستخدم بدون اسم',
    email: u.email || '',
    phone: u.phone || '',
    photoURL: u.photoURL || ''
  }));

  const currentOwnerText = place.ownerId 
    ? (place.ownerName || place.ownerEmail || place.ownerId) 
    : 'بدون مستخدم (ملك المنصة مباشرة)';

  const modal = showModal({
    title: `🔄 نقل ملكية: ${escHtml(place.name || 'المكان')}`,
    size: 'md',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px;padding:4px">
        <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:var(--radius-md);padding:10px 14px;font-size:13px">
          <div style="margin-bottom:4px"><strong>النشاط الحالي:</strong> ${escHtml(place.name)}</div>
          <div style="color:var(--primary);font-weight:600"><strong>المالك الحالي:</strong> ${escHtml(currentOwnerText)}</div>
        </div>

        <p style="font-size:12.5px;color:var(--text-secondary);margin:0;line-height:1.6">
          اختر المستخدم الذي ترغب في نقل ملكية هذا المكان إليه. سيتمكن هذا المستخدم بعد ذلك من إدارة وتعديل المكان وإضافة العروض والمنتجات من لوحة تحكمه الخاصة.
        </p>

        <!-- Live Search for Users -->
        <div style="position:relative">
          <input 
            type="search" 
            id="transfer-user-search-input" 
            class="form-input" 
            placeholder="🔍 ابحث في المستخدمين (بالاسم، الإيميل، أو رقم الهاتف)..." 
            autocomplete="off"
            style="padding-right:36px"
          />
          <span style="position:absolute;right:12px;top:50%;transform:translateY(-50%);pointer-events:none">🔎</span>
        </div>

        <!-- Users Selection Area -->
        <div id="transfer-users-list" style="max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--surface);display:flex;flex-direction:column;gap:2px;padding:4px">
          
          <!-- Option: No Owner (Platform Only) -->
          <label class="transfer-user-item" style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--radius-sm);cursor:pointer;transition:background 0.15s">
            <input type="radio" name="transfer-selected-user" value="none" ${!place.ownerId ? 'checked' : ''} />
            <div style="font-size:1.2rem">🏢</div>
            <div style="flex:1">
              <div style="font-weight:700;font-size:13px;color:var(--text-primary)">بدون مالك (تابع للمنصة مباشرة)</div>
              <div style="font-size:11px;color:var(--text-muted)">إلغاء ارتباط المكان بأي مستخدم</div>
            </div>
          </label>

          ${users.map(u => {
            const isSelected = place.ownerId === u.uid;
            return `
              <label class="transfer-user-item" data-uname="${escAttr(u.displayName.toLowerCase())}" data-uemail="${escAttr(u.email.toLowerCase())}" data-uphone="${escAttr(u.phone)}" style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--radius-sm);cursor:pointer;transition:background 0.15s">
                <input type="radio" name="transfer-selected-user" value="${escAttr(u.uid)}" data-name="${escAttr(u.displayName)}" data-email="${escAttr(u.email)}" ${isSelected ? 'checked' : ''} />
                <div style="width:34px;height:34px;border-radius:50%;background:var(--primary-alpha);color:var(--primary);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0">
                  ${u.photoURL ? `<img src="${escAttr(u.photoURL)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover" />` : (u.displayName ? u.displayName.charAt(0) : '👤')}
                </div>
                <div style="flex:1;min-width:0">
                  <div style="font-weight:700;font-size:13px;color:var(--text-primary)" class="truncate">${escHtml(u.displayName)}</div>
                  <div style="font-size:11px;color:var(--text-muted)" class="truncate">${escHtml(u.email || u.phone || 'بدون إيميل')}</div>
                </div>
                ${isSelected ? '<span class="chip chip--success" style="font-size:10px;padding:1px 6px">المالك الحالي</span>' : ''}
              </label>
            `;
          }).join('')}
        </div>
      </div>
    `,
    buttons: [
      {
        label: '🔄 تأكيد ونقل الملكية الآن',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const selectedRadio = document.querySelector('input[name="transfer-selected-user"]:checked');
          if (!selectedRadio) {
            toast.warning('يرجى اختيار مستخدم من القائمة لنقل الملكية إليه');
            return;
          }

          const selectedVal = selectedRadio.value;
          let updates = {};

          if (selectedVal === 'none') {
            updates = {
              ownerId: null,
              ownerEmail: null,
              ownerName: null,
              updatedAt: serverTimestamp()
            };
          } else {
            const targetUser = users.find(u => u.uid === selectedVal);
            updates = {
              ownerId: selectedVal,
              ownerEmail: targetUser?.email || '',
              ownerName: targetUser?.displayName || targetUser?.email || 'مستخدم',
              updatedAt: serverTimestamp()
            };
          }

          try {
            await dbUpdate(`places/${placeId}`, updates);

            let placeData = adminCache.places ? adminCache.places[placeId] : (await getPlace(placeId));
            if (placeData) {
              Object.assign(placeData, updates);
              await syncPlaceToWorkerTurso(placeId, placeData);
              await invalidateLocalPlaceCache(placeId, placeData.slug);
            }

            if (adminCache.places && adminCache.places[placeId]) {
              Object.assign(adminCache.places[placeId], updates);
            }

            toast.success(selectedVal === 'none' 
              ? `تم إلغاء ارتباط المكان وأصبح تابعاً للمنصة مباشرة` 
              : `تم نقل ملكية "${place.name}" بنجاح! سيظهر للمستخدم الآن في لوحة تحكمه.`
            );
            modal.close();
            switchAdminSection('places', false);
          } catch (err) {
            console.error(err);
            toast.error('فشل نقل الملكية: ' + err.message);
          }
        }
      },
      {
        label: 'إلغاء',
        type: 'ghost',
        closeOnClick: true
      }
    ]
  });

  // Setup Live User Search Filter inside Modal
  setTimeout(() => {
    const searchInput = document.getElementById('transfer-user-search-input');
    const userItems = document.querySelectorAll('.transfer-user-item');
    searchInput?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      userItems.forEach(item => {
        const uname = item.getAttribute('data-uname') || '';
        const uemail = item.getAttribute('data-uemail') || '';
        const uphone = item.getAttribute('data-uphone') || '';
        const isNoOwner = !item.hasAttribute('data-uname');
        const match = isNoOwner || !q || uname.includes(q) || uemail.includes(q) || uphone.includes(q);
        item.style.display = match ? 'flex' : 'none';
      });
    });
  }, 100);
};

window.editPlaceAdmin = async (placeId) => {
  let place = adminCache.places ? adminCache.places[placeId] : null;
  if (!place && adminCache.places) {
    place = Object.values(adminCache.places).find(p => p && (p._id === placeId || p.id === placeId));
  }
  if (!place) {
    place = await dbGet(`places/${placeId}`);
  }
  if (!place) {
    toast.error('لم يتم العثور على بيانات هذا المكان أو الشخص');
    return;
  }

  if (!adminCache.categories) {
    adminCache.categories = (await getCategories()) || [];
  }
  const categories = adminCache.categories || [];

  const placeArea = (place.area || '').trim();
  const isCustomArea = Boolean(placeArea && !MANZALA_VILLAGES_LIST.includes(placeArea));

  const modal = showModal({
    title: `✏️ تعديل بيانات: ${escHtml(place.name || 'المكان')}`,
    size: 'lg',
    content: `
      <form id="admin-edit-place-form" style="display:flex;flex-direction:column;gap:14px;max-height:72vh;overflow-y:auto;padding:4px 8px" onsubmit="return false;">
        
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
          <div class="form-group">
            <label class="form-label">الاسم بالعربية <span class="required">*</span></label>
            <input type="text" id="aep-name" class="form-input" required value="${escAttr(place.name || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">الاسم بالإنجليزية (اختياري)</label>
            <input type="text" id="aep-nameEn" class="form-input" style="direction:ltr;text-align:left" value="${escAttr(place.nameEn || '')}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
          <div class="form-group">
            <label class="form-label">التصنيف الرئيسي <span class="required">*</span></label>
            <select id="aep-categoryId" class="form-select" required>
              ${categories.map(c => `
                <option value="${c.slug || c._key}" ${(place.categoryId === (c.slug || c._key)) ? 'selected' : ''}>
                  ${c.icon || '📁'} ${c.name}
                </option>
              `).join('')}
              <option value="other" ${place.customCategory ? 'selected' : ''}>✨ أخرى (تصنيف مخصص)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">المهنة أو التخصص الدقيق</label>
            <select id="aep-subcategoryId" class="form-select">
              <option value="">-- بدون مهنة فرعية (عام) --</option>
              ${ALL_PROFESSIONS.map(p => `
                <option value="${p.id}" ${(place.subcategoryId === p.id || place.subcategory_id === p.id) ? 'selected' : ''}>
                  ${p.categoryIcon || '📁'} ${p.name} (${p.categoryName})
                </option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">تصنيف مخصص (إذا كان غير مدرج)</label>
            <input type="text" id="aep-customCategory" class="form-input" placeholder="مثال: استوديو تصوير، رخام وجرانيت" value="${escAttr(place.customCategory || '')}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
          <div class="form-group">
            <label class="form-label">رقم الهاتف للتواصل</label>
            <input type="tel" id="aep-phone" class="form-input" placeholder="010XXXXXXXX أو 17555" value="${escAttr(place.phone || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">رقم الواتساب</label>
            <input type="tel" id="aep-whatsapp" class="form-input" placeholder="010XXXXXXXX" value="${escAttr(place.whatsapp || '')}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
          <div class="form-group">
            <label class="form-label">المنطقة داخل المنزلة / المطرية <span class="required">*</span></label>
            <select id="aep-area" class="form-select">
              ${MANZALA_VILLAGES_LIST.map(a => `<option value="${escAttr(a)}" ${(placeArea === a || (!placeArea && a === 'المنزلة')) ? 'selected' : ''}>📍 ${a}</option>`).join('')}
              <option value="other" ${isCustomArea ? 'selected' : ''}>✏️ بلد أو قرية أخرى...</option>
            </select>
            <div id="aep-custom-area-group" style="margin-top:8px;${isCustomArea ? '' : 'display:none'}">
              <input type="text" id="aep-custom-area" class="form-input" placeholder="اكتب اسم البلد أو القرية هنا..." value="${escAttr(isCustomArea ? placeArea : '')}" style="font-size:12.5px" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">نوع وسيلة التوصيل / النقل (إن وجد)</label>
            <select id="aep-deliveryType" class="form-select">
              <option value="" ${!place.deliveryType ? 'selected' : ''}>بدون (نشاط عادي)</option>
              <option value="motorcycle" ${place.deliveryType === 'motorcycle' ? 'selected' : ''}>🏍️ موتوسيكل دليفري</option>
              <option value="tuktuk" ${place.deliveryType === 'tuktuk' ? 'selected' : ''}>🛺 توكتوك مشاوير</option>
              <option value="car" ${place.deliveryType === 'car' ? 'selected' : ''}>🚗 سيارة ملاكي / رحلات</option>
              <option value="taxi" ${place.deliveryType === 'taxi' ? 'selected' : ''}>🚕 تاكسي</option>
              <option value="bus" ${place.deliveryType === 'bus' ? 'selected' : ''}>🚌 اتوبيس</option>
              <option value="pickup_quarter" ${place.deliveryType === 'pickup_quarter' ? 'selected' : ''}>🛻 عربية ربع نقل</option>
              <option value="pickup_half" ${place.deliveryType === 'pickup_half' ? 'selected' : ''}>🚚 عربية نص نقل</option>
              <option value="truck_heavy" ${place.deliveryType === 'truck_heavy' ? 'selected' : ''}>🚛 عربية نقل كبير</option>
              <option value="cart_donkey" ${place.deliveryType === 'cart_donkey' ? 'selected' : ''}>🫏 عربية بحمار</option>
              <option value="cart_horse" ${place.deliveryType === 'cart_horse' ? 'selected' : ''}>🐎 عربية بحصان</option>
              <option value="loader" ${place.deliveryType === 'loader' ? 'selected' : ''}>🚜 لودر</option>
              <option value="tractor_trailer" ${place.deliveryType === 'tractor_trailer' ? 'selected' : ''}>🚜 جرار ومقطورة</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">العنوان بالتفصيل أو Plus Code</label>
          <input type="text" id="aep-address" class="form-input" placeholder="مثال: الضهير، مركز المنزلة أو 5XVJ+GF مركز المنزلة" value="${escAttr(place.address || '')}" />
        </div>

        <div class="form-group">
          <label class="form-label">رابط خرائط جوجل (Google Maps Link) أو العنوان</label>
          <input type="text" id="aep-mapsLink" class="form-input" placeholder="مثال: https://maps.app.goo.gl/ruGRycBTGHt8Ecr2A" value="${escAttr(place.mapsLink || '')}" />
          <p style="font-size:11.5px;color:var(--text-muted);margin-top:4px">💡 يدعم روابط خرائط Google القصيرة، أكواد Plus Codes، والعناوين النصية لتوليد الخريطة بدقة.</p>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-bottom:8px">
          <!-- Cover Image -->
          <div class="form-group" style="margin-bottom:0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
              <label class="form-label" style="margin:0">صورة الغلاف (Cover)</label>
              <label for="aep-cover-file" class="btn btn-xs" style="background:#0284C7;color:#fff;border-radius:6px;cursor:pointer;padding:3px 8px;font-size:11px">📁 رفع صورة</label>
              <input type="file" id="aep-cover-file" accept="image/jpeg,image/png,image/webp" style="display:none" />
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <input type="url" id="aep-coverImageUrl" class="form-input" placeholder="https://..." value="${escAttr(place.coverImageUrl || '')}" style="font-size:12.5px" />
              <img id="aep-cover-preview" src="${escAttr(place.coverImageUrl || 'assets/images/default-cover.png')}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;border:1px solid rgba(255,255,255,0.2);flex-shrink:0" />
            </div>
            <div id="aep-cover-status" style="font-size:11px;color:#38BDF8;margin-top:3px;min-height:16px"></div>
          </div>

          <!-- Logo Image -->
          <div class="form-group" style="margin-bottom:0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
              <label class="form-label" style="margin:0">شعار المكان (Logo)</label>
              <label for="aep-logo-file" class="btn btn-xs" style="background:#0284C7;color:#fff;border-radius:6px;cursor:pointer;padding:3px 8px;font-size:11px">📁 رفع لوجو</label>
              <input type="file" id="aep-logo-file" accept="image/jpeg,image/png,image/webp" style="display:none" />
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <input type="url" id="aep-logoUrl" class="form-input" placeholder="https://..." value="${escAttr(place.logoUrl || '')}" style="font-size:12.5px" />
              <img id="aep-logo-preview" src="${escAttr(place.logoUrl || 'assets/images/default-logo.png')}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;border:1px solid rgba(255,255,255,0.2);flex-shrink:0" />
            </div>
            <div id="aep-logo-status" style="font-size:11px;color:#38BDF8;margin-top:3px;min-height:16px"></div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px">
          <div class="form-group">
            <label class="form-label">حالة النشر</label>
            <select id="aep-status" class="form-select">
              <option value="published" ${place.status === 'published' ? 'selected' : ''}>منشور (يعمل)</option>
              <option value="pending" ${place.status === 'pending' ? 'selected' : ''}>معلق قيد المراجعة</option>
              <option value="rejected" ${place.status === 'rejected' ? 'selected' : ''}>مرفوض</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">حالة التوفر (متاح الآن)</label>
            <select id="aep-availabilityStatus" class="form-select">
              <option value="available" ${(place.availabilityStatus === 'available' || place.availability_status === 'available' || !place.availabilityStatus) ? 'selected' : ''}>🟢 متاح الآن للعمل / الطلبات</option>
              <option value="busy" ${(place.availabilityStatus === 'busy' || place.availability_status === 'busy') ? 'selected' : ''}>🟡 مشغول حالياً (يرجى الانتظار)</option>
              <option value="unavailable" ${(place.availabilityStatus === 'unavailable' || place.availability_status === 'unavailable') ? 'selected' : ''}>🔴 غير متاح حالياً / مغلق مؤقتاً</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">حالة التوثيق</label>
            <select id="aep-isVerified" class="form-select">
              <option value="false" ${!place.isVerified ? 'selected' : ''}>غير موثق</option>
              <option value="true" ${place.isVerified ? 'selected' : ''}>موثق بالعلامة المعتمدة ✓</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">الوصف والنبذة التعريفية</label>
          <textarea id="aep-description" class="form-textarea" rows="3" placeholder="اكتب وصفاً للنشاط أو الخدمات المقدمة...">${escHtml(place.description || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">الخدمات والمميزات (مفصولة بفواصل)</label>
          <input type="text" id="aep-services" class="form-input" placeholder="توصيل للمنازل، دفع بالفيزا، متاح 24 ساعة" value="${escAttr(place.services ? place.services.join('، ') : '')}" />
        </div>

        <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:12px">
          <label class="form-label" style="font-weight:700;margin-bottom:8px">🌐 روابط التواصل الاجتماعي والموقع الإلكتروني</label>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
            <div class="form-group">
              <label class="form-label" style="font-size:11px">📘 Facebook</label>
              <input type="text" inputmode="url" id="aep-social-facebook" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.facebook || '')}" style="direction:ltr" autocomplete="off" />
            </div>
            <div class="form-group">
              <label class="form-label" style="font-size:11px">✖️ X (Twitter)</label>
              <input type="text" inputmode="url" id="aep-social-x" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.x || place.social?.twitter || '')}" style="direction:ltr" autocomplete="off" />
            </div>
            <div class="form-group">
              <label class="form-label" style="font-size:11px">📷 Instagram</label>
              <input type="text" inputmode="url" id="aep-social-instagram" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.instagram || '')}" style="direction:ltr" autocomplete="off" />
            </div>
            <div class="form-group">
              <label class="form-label" style="font-size:11px">🎵 TikTok</label>
              <input type="text" inputmode="url" id="aep-social-tiktok" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.tiktok || '')}" style="direction:ltr" autocomplete="off" />
            </div>
            <div class="form-group">
              <label class="form-label" style="font-size:11px">🧵 Threads</label>
              <input type="text" inputmode="url" id="aep-social-threads" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.threads || '')}" style="direction:ltr" autocomplete="off" />
            </div>
            <div class="form-group">
              <label class="form-label" style="font-size:11px">▶️ YouTube</label>
              <input type="text" inputmode="url" id="aep-social-youtube" class="form-input" placeholder="djmrpoop أو @djmrpoop أو https://..." value="${escAttr(place.social?.youtube || '')}" style="direction:ltr" autocomplete="off" />
            </div>
          </div>
          <div class="form-group" style="margin-top:8px">
            <label class="form-label" style="font-size:11px">🌍 الموقع الإلكتروني الرسمي (Website)</label>
            <input type="text" inputmode="url" id="aep-social-website" class="form-input" placeholder="yoursite.com أو https://..." value="${escAttr(place.social?.website || '')}" style="direction:ltr" autocomplete="off" />
          </div>
        </div>

        <!-- Accepted Payment Methods (3D Badges) -->
        ${renderPaymentSelectForm(place.paymentMethods || place.payment_methods || place.stats?.paymentMethods, 'aep-pay')}

      </form>
    `,
    buttons: [
      {
        label: '💾 حفظ كافة التعديلات',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const name = document.getElementById('aep-name')?.value.trim();
          if (!name) {
            toast.error('يرجى كتابة اسم المكان أو الشخص');
            return;
          }

          const rawServices = document.getElementById('aep-services')?.value || '';
          const servicesArr = rawServices.split(/[،,]/).map(s => s.trim()).filter(Boolean);

          const updates = {
            name,
            nameEn: document.getElementById('aep-nameEn')?.value.trim() || '',
            categoryId: document.getElementById('aep-categoryId')?.value || 'general',
            subcategoryId: document.getElementById('aep-subcategoryId')?.value || '',
            subcategory_id: document.getElementById('aep-subcategoryId')?.value || '',
            customCategory: document.getElementById('aep-customCategory')?.value.trim() || '',
            phone: document.getElementById('aep-phone')?.value.trim() || '',
            whatsapp: document.getElementById('aep-whatsapp')?.value.trim() || '',
            area: (document.getElementById('aep-area')?.value === 'other'
              ? (document.getElementById('aep-custom-area')?.value.trim() || 'المنزلة')
              : (document.getElementById('aep-area')?.value || 'المنزلة')),
            deliveryType: document.getElementById('aep-deliveryType')?.value || null,
            address: document.getElementById('aep-address')?.value.trim() || '',
            mapsLink: document.getElementById('aep-mapsLink')?.value.trim() || '',
            coverImageUrl: document.getElementById('aep-coverImageUrl')?.value.trim() || '',
            logoUrl: document.getElementById('aep-logoUrl')?.value.trim() || '',
            status: document.getElementById('aep-status')?.value || 'published',
            availabilityStatus: document.getElementById('aep-availabilityStatus')?.value || 'available',
            availability_status: document.getElementById('aep-availabilityStatus')?.value || 'available',
            isVerified: document.getElementById('aep-isVerified')?.value === 'true',
            description: document.getElementById('aep-description')?.value.trim() || '',
            services: servicesArr,
            paymentMethods: getSelectedPaymentMethods('aep-pay'),
            payment_methods: getSelectedPaymentMethods('aep-pay'),
            social: {
              facebook: normalizeSocialLink('facebook', document.getElementById('aep-social-facebook')?.value),
              x: normalizeSocialLink('x', document.getElementById('aep-social-x')?.value),
              twitter: normalizeSocialLink('x', document.getElementById('aep-social-x')?.value),
              instagram: normalizeSocialLink('instagram', document.getElementById('aep-social-instagram')?.value),
              tiktok: normalizeSocialLink('tiktok', document.getElementById('aep-social-tiktok')?.value),
              threads: normalizeSocialLink('threads', document.getElementById('aep-social-threads')?.value),
              youtube: normalizeSocialLink('youtube', document.getElementById('aep-social-youtube')?.value),
              website: normalizeSocialLink('website', document.getElementById('aep-social-website')?.value)
            },
            updatedAt: serverTimestamp()
          };
          // Keep Egyptian contact numbers as text and normalize Arabic numerals.
          const normalizeAdminContact = (value) => {
            const digitMap = '٠١٢٣٤٥٦٧٨٩';
            const persianDigitMap = '۰۱۲۳۴۵۶۷۸۹';
            const digits = String(value ?? '')
              .replace(/[٠-٩]/g, d => String(digitMap.indexOf(d)))
              .replace(/[۰-۹]/g, d => String(persianDigitMap.indexOf(d)));
            return digits.replace(/[^0-9+]/g, '').trim();
          };
          updates.phone = normalizeAdminContact(updates.phone);
          updates.whatsapp = normalizeAdminContact(updates.whatsapp);
          if (updates.phone.startsWith('+20')) updates.phone = '0' + updates.phone.slice(3);
          else if (updates.phone.startsWith('20') && updates.phone.length >= 12) updates.phone = '0' + updates.phone.slice(2);
          if (updates.whatsapp.startsWith('+20')) updates.whatsapp = '0' + updates.whatsapp.slice(3);
          else if (updates.whatsapp.startsWith('20') && updates.whatsapp.length >= 12) updates.whatsapp = '0' + updates.whatsapp.slice(2);

          const mapsLinkVal = document.getElementById('aep-mapsLink')?.value.trim() || '';
          const addressVal = document.getElementById('aep-address')?.value.trim() || '';
          let coords = await extractCoordinates(mapsLinkVal);
          if (!coords && addressVal) {
            coords = await extractCoordinates(addressVal);
          }
          if (coords && coords.lat && coords.lng) {
            updates.location = { lat: coords.lat, lng: coords.lng };
          }

          if (isAtmPlace({ id: placeId, ...place, ...updates })) {
            updates.coverImageUrl = updates.coverImageUrl || ATM_UNIFIED_COVER;
            updates.logoUrl = updates.logoUrl || ATM_UNIFIED_LOGO;
            updates.alwaysOpen = true;
          }

          try {
            // Single authoritative write: avoid racing a legacy write and the Worker sync.
            await syncPlaceToWorkerTurso(placeId, { ...place, ...updates, id: placeId, slug: place.slug || updates.slug });

            // Verify that Turso persisted both contact fields before closing the editor.
            const token = await getIdToken();
            const verifyResponse = await api.get(`/api/places?id=${encodeURIComponent(placeId)}`, token);
            const savedPlace = verifyResponse?.data || verifyResponse?.place || null;
            if (!savedPlace || String(savedPlace.phone || '') !== String(updates.phone || '') || String(savedPlace.whatsapp || '') !== String(updates.whatsapp || '')) {
              throw new Error('لم يؤكد الخادم حفظ رقم الهاتف والواتساب. لم يتم إغلاق نافذة التعديل.');
            }
            await invalidateLocalPlaceCache(placeId, place.slug);

            if (adminCache.places && adminCache.places[placeId]) {
              Object.assign(adminCache.places[placeId], updates);
            }

            if (updates.isVerified && !place.isVerified) {
              broadcastPlaceVerifiedNotification({ id: placeId, ...place, ...updates }).catch(() => {});
            }

            toast.success('تم حفظ وتحديث بيانات المكان بنجاح ✨');
            modal.close();
            adminCache.places = null;
            switchAdminSection('places', false);
          } catch (err) {
            console.error(err);
            toast.error('فشل حفظ التعديلات: ' + err.message);
          }
        }
      },
      {
        label: 'إلغاء',
        type: 'ghost',
        closeOnClick: true
      }
    ]
  });

  initPaymentFormEvents('aep-pay');

  ['facebook', 'x', 'instagram', 'tiktok', 'threads', 'youtube', 'website'].forEach(plat => {
    const el = document.getElementById(`aep-social-${plat}`);
    if (el) attachSmartSocialInput(el, plat);
  });

  document.getElementById('aep-area')?.addEventListener('change', (e) => {
    const isOther = e.target.value === 'other';
    const customGroup = document.getElementById('aep-custom-area-group');
    if (customGroup) customGroup.style.display = isOther ? 'block' : 'none';
  });

  const coverFileInput = document.getElementById('aep-cover-file');
  const coverUrlInput = document.getElementById('aep-coverImageUrl');
  const coverPreview = document.getElementById('aep-cover-preview');
  const coverStatus = document.getElementById('aep-cover-status');

  coverFileInput?.addEventListener('change', async () => {
    const file = coverFileInput.files?.[0];
    if (!file) return;
    let localUrl = '';
    try {
      localUrl = URL.createObjectURL(file);
      if (coverPreview) coverPreview.src = localUrl;
    } catch (_) {}
    if (coverStatus) coverStatus.innerHTML = '⏳ جاري رفع صورة الغلاف...';
    try {
      const res = await uploadImage(file, 'places');
      if (coverUrlInput) coverUrlInput.value = res.url;
      if (coverPreview) coverPreview.src = res.url;
      if (coverStatus) coverStatus.innerHTML = '✅ تم رفع الغلاف بنجاح';
      toast.success('تم رفع صورة الغلاف بنجاح');
    } catch (err) {
      if (coverStatus) coverStatus.innerHTML = `<span style="color:#EF4444">❌ فشل الرفع: ${escHtml(err.message)}</span>`;
      toast.error('فشل رفع صورة الغلاف: ' + err.message);
    } finally {
      if (localUrl) { try { URL.revokeObjectURL(localUrl); } catch (_) {} }
      coverFileInput.value = '';
    }
  });

  const logoFileInput = document.getElementById('aep-logo-file');
  const logoUrlInput = document.getElementById('aep-logoUrl');
  const logoPreview = document.getElementById('aep-logo-preview');
  const logoStatus = document.getElementById('aep-logo-status');

  logoFileInput?.addEventListener('change', async () => {
    const file = logoFileInput.files?.[0];
    if (!file) return;
    let localUrl = '';
    try {
      localUrl = URL.createObjectURL(file);
      if (logoPreview) logoPreview.src = localUrl;
    } catch (_) {}
    if (logoStatus) logoStatus.innerHTML = '⏳ جاري رفع اللوجو...';
    try {
      const res = await uploadImage(file, 'places');
      if (logoUrlInput) logoUrlInput.value = res.url;
      if (logoPreview) logoPreview.src = res.url;
      if (logoStatus) logoStatus.innerHTML = '✅ تم رفع اللوجو بنجاح';
      toast.success('تم رفع اللوجو بنجاح');
    } catch (err) {
      if (logoStatus) logoStatus.innerHTML = `<span style="color:#EF4444">❌ فشل الرفع: ${escHtml(err.message)}</span>`;
      toast.error('فشل رفع اللوجو: ' + err.message);
    } finally {
      if (localUrl) { try { URL.revokeObjectURL(localUrl); } catch (_) {} }
      logoFileInput.value = '';
    }
  });

  coverUrlInput?.addEventListener('input', () => {
    if (coverPreview && coverUrlInput.value.trim()) coverPreview.src = coverUrlInput.value.trim();
  });
  logoUrlInput?.addEventListener('input', () => {
    if (logoPreview && logoUrlInput.value.trim()) logoPreview.src = logoUrlInput.value.trim();
  });
};

window.viewPlaceAnalyticsAdmin = async (placeId) => {
  let place = adminCache.places ? adminCache.places[placeId] : null;
  if (!place && adminCache.places) {
    place = Object.values(adminCache.places).find(p => p && (p._id === placeId || p.id === placeId));
  }
  if (!place) {
    place = await dbGet(`places/${placeId}`);
  }
  const placeName = place?.name || 'المكان';

  showModal({
    title: `📊 تقرير النشاط: ${escHtml(placeName)}`,
    size: 'lg',
    content: `<div id="admin-analytics-modal-content" style="padding:10px 4px;min-height:260px"><div class="skeleton" style="height:220px;border-radius:12px"></div></div>`,
    buttons: [
      {
        label: '✏️ تعديل هذا المكان',
        type: 'secondary',
        onClick: () => {
          if (typeof window.editPlaceAdmin === 'function') window.editPlaceAdmin(placeId);
        }
      },
      {
        label: 'إغلاق',
        type: 'ghost',
        closeOnClick: true
      }
    ]
  });

  try {
    const res = await getPlaceAnalyticsReport(placeId);
    const rep = res?.report || {};
    const topKeywords = rep.topKeywords || [];

    const container = document.getElementById('admin-analytics-modal-content');
    if (!container) return;

    container.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:18px;background:var(--surface-2,#0f172a);padding:12px 16px;border-radius:10px;border:1px solid var(--border,#334155)">
        <div>
          <div style="font-weight:800;font-size:16px;color:var(--text-primary,#fff)">${escHtml(placeName)}</div>
          <div style="font-size:12px;color:var(--text-muted,#94a3b8)">📍 ${escHtml(place?.area || 'المنزلة')} | ${escHtml(place?.categoryName || place?.categoryId || 'عام')}</div>
        </div>
        <a href="${getPlaceUrl(place?.slug || placeId)}" target="_blank" class="btn btn-xs" style="background:#334155;color:#fff;border-radius:6px;padding:6px 12px;font-weight:700;display:inline-flex;align-items:center;gap:6px">
          <span>🔗 زيارة الصفحة العامة</span>
        </a>
      </div>

      <!-- KPI Metrics Grid -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:12px;margin-bottom:20px">
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">👁️</div>
          <div style="font-size:22px;font-weight:900;color:var(--primary,#0284c7)">${rep.views || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">مشاهدات الملف</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">📞</div>
          <div style="font-size:22px;font-weight:900;color:#0284C7">${rep.phoneClicks || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">اتصال هاتفي</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">💬</div>
          <div style="font-size:22px;font-weight:900;color:#16A34A">${rep.whatsappClicks || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">محادثات واتساب</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">🗺️</div>
          <div style="font-size:22px;font-weight:900;color:#D97706">${rep.directionsClicks || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">طلبات الاتجاهات</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">❤️</div>
          <div style="font-size:22px;font-weight:900;color:#DC2626">${rep.favoriteClicks || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">حفظ بالمفضلة</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">📤</div>
          <div style="font-size:22px;font-weight:900;color:#7C3AED">${rep.shareClicks || 0}</div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">مشاركات الرابط</div>
        </div>
        <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;text-align:center">
          <div style="font-size:22px">⭐</div>
          <div style="font-size:22px;font-weight:900;color:#EAB308">${(rep.rating || 0).toFixed(1)} <span style="font-size:12px;font-weight:normal;color:var(--text-muted,#64748b)">(${rep.reviewsCount || 0})</span></div>
          <div style="font-size:11.5px;color:var(--text-secondary,#94a3b8)">التقييمات</div>
        </div>
      </div>

      <!-- Top Keywords Section -->
      <div style="background:var(--surface,#1e293b);border:1px solid var(--border,#334155);border-radius:10px;padding:16px">
        <h4 style="margin:0 0 10px 0;font-size:14px;font-weight:800;color:var(--text-primary,#fff);display:flex;align-items:center;gap:6px">
          <span>🔍 أكثر كلمات البحث التي أوصلت العملاء لهذا النشاط</span>
        </h4>
        ${topKeywords && topKeywords.length > 0 ? `
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:right">
              <thead>
                <tr style="border-bottom:1px solid var(--border,#334155);color:var(--text-secondary,#94a3b8)">
                  <th style="padding:8px">#</th>
                  <th style="padding:8px">كلمة البحث</th>
                  <th style="padding:8px;text-align:center">عدد مرات التوجيه</th>
                </tr>
              </thead>
              <tbody>
                ${topKeywords.map((k, idx) => `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.05)">
                    <td style="padding:8px;color:var(--text-muted,#64748b)">${idx + 1}</td>
                    <td style="padding:8px;font-weight:700">🔎 ${escHtml(k.keyword)}</td>
                    <td style="padding:8px;text-align:center;font-weight:800;color:var(--primary,#0284c7)">${k.count}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div style="text-align:center;padding:20px;color:var(--text-muted,#94a3b8);font-size:12.5px">
            لا توجد بيانات كلمات بحث مسجلة حتى الآن. عند قيام الزوار بالبحث عن خدمات أو منتجات والتوجيه لهذا المكان ستظهر الكلمات هنا.
          </div>
        `}
      </div>
    `;
  } catch (err) {
    console.error('Failed to load admin analytics:', err);
    const container = document.getElementById('admin-analytics-modal-content');
    if (container) {
      container.innerHTML = `<div style="text-align:center;color:#ef4444;padding:24px">تعذر تحميل بيانات التقرير حالياً.</div>`;
    }
  }
};

window.deletePlaceAdmin = async (placeId) => {
  const ok = await showConfirm({
    title: 'حذف المكان نهائياً',
    message: 'هل أنت متأكد من حذف هذا المكان من المنصة؟ لن تتمكن من استرجاع بياناته بعد الحذف.',
    confirmType: 'danger'
  });
  if (ok) {
    try {
      let place = adminCache.places ? adminCache.places[placeId] : null;
      if (!place && adminCache.places) {
        place = Object.values(adminCache.places).find(p => p && (p._id === placeId || p.id === placeId));
      }
      if (!place) place = await dbGet(`places/${placeId}`);
      if (place?.slug) await dbRemove(`slugIndex/${place.slug}`).catch(() => {});
      await dbRemove(`places/${placeId}`);

      // Sync deletion to Turso & Invalidate cache
      await invalidateLocalPlaceCache(placeId, place?.slug);

      if (adminCache.places) {
        delete adminCache.places[placeId];
        for (const [k, v] of Object.entries(adminCache.places)) {
          if (v && (v._id === placeId || v.id === placeId || k === placeId)) {
            delete adminCache.places[k];
          }
        }
      }
      toast.success('تم حذف المكان بنجاح');
      switchAdminSection('places', false);
    } catch (err) {
      toast.error('فشل الحذف: ' + err.message);
    }
  }
};

window.approveVerification = async (reqId, placeId) => {
  let targetPlaceId = placeId;

  // If placeId is a request ID or not found in adminCache.places, let admin link or confirm
  if (targetPlaceId.startsWith('fvr_') || (adminCache.places && !adminCache.places[targetPlaceId])) {
    const req = adminCache.verificationRequests ? adminCache.verificationRequests[reqId] : null;
    const reqPlaceName = req?.placeName || '';
    
    // Attempt auto-match in adminCache.places
    let suggestedId = '';
    if (adminCache.places && reqPlaceName) {
      const match = Object.values(adminCache.places).find(p => p && p.name && (p.name.includes(reqPlaceName) || reqPlaceName.includes(p.name)));
      if (match) suggestedId = match.id || match._id;
    }

    const input = prompt(
      `ربط التوثيق بمكان في الدليل:\nاسم المحل في الطلب: "${reqPlaceName}"\n\nأدخل كود المكان (Place ID) لتطبيق التوثيق عليه (أو اضغط حسناً للاستمرار):`,
      suggestedId || targetPlaceId
    );
    if (input === null) return;
    if (input.trim()) targetPlaceId = input.trim();
  }

  const months = prompt('كم شهر تريد أن يستمر هذا التوثيق؟\n(اكتب عدد الأشهر، أو اتركه فارغاً ليكون توثيق دائم مدى الحياة)', '12');
  if (months === null) return;

  const updates = {
    isVerified: true,
    verificationStatus: 'verified',
    verifiedAt: serverTimestamp()
  };

  if (months.trim() !== '' && !isNaN(months) && Number(months) > 0) {
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + Number(months));
    updates.verifiedUntil = expiresAt.getTime();
  } else {
    updates.verifiedUntil = null;
  }

  try {
    await updateVerificationRequestTurso(reqId, 'approved', updates.verifiedUntil);
    await dbUpdate(`verificationRequests/${reqId}`, {
      status: 'approved',
      reviewedAt: serverTimestamp()
    }).catch(() => {});
    
    if (targetPlaceId && !targetPlaceId.startsWith('fvr_')) {
      await dbUpdate(`places/${targetPlaceId}`, updates).catch(() => {});

      let placeData = adminCache.places ? adminCache.places[targetPlaceId] : (await getPlace(targetPlaceId));
      if (placeData) {
        Object.assign(placeData, updates);
        await syncPlaceToWorkerTurso(targetPlaceId, placeData);
        await invalidateLocalPlaceCache(targetPlaceId, placeData.slug);
      }

      if (adminCache.places && adminCache.places[targetPlaceId]) {
        Object.assign(adminCache.places[targetPlaceId], updates);
      }

      if (placeData) broadcastPlaceVerifiedNotification(placeData).catch(() => {});
    }

    if (adminCache.verificationRequests && adminCache.verificationRequests[reqId]) {
      adminCache.verificationRequests[reqId].status = 'approved';
      adminCache.verificationRequests[reqId].verifiedUntil = updates.verifiedUntil;
    }

    toast.success('تم قبول طلب التوثيق وتفعيل العلامة المعتمدة بنجاح ✓');
    renderAdminVerification(document.getElementById('admin-content') || document.querySelector('.admin-main') || document.getElementById('admin-sec-verification'));
  } catch (err) {
    console.error(err);
    toast.error('فشلت العملية: ' + err.message);
  }
};

window.rejectVerification = async (reqId, placeId) => {
  if (!confirm('هل أنت متأكد من رفض هذا الطلب؟')) return;
  try {
    await updateVerificationRequestTurso(reqId, 'rejected');
    await dbUpdate(`verificationRequests/${reqId}`, {
      status: 'rejected',
      reviewedAt: serverTimestamp()
    }).catch(() => {});
    await dbUpdate(`places/${placeId}`, {
      verificationStatus: 'unverified'
    });
    const placeData = adminCache.places ? adminCache.places[placeId] : (await getPlace(placeId));
    if (placeData) {
      placeData.verificationStatus = 'unverified';
      await syncPlaceToWorkerTurso(placeId, placeData);
    }

    if (adminCache.verificationRequests && adminCache.verificationRequests[reqId]) {
      adminCache.verificationRequests[reqId].status = 'rejected';
    }

    toast.success('تم رفض الطلب');
    switchAdminSection(_currentSection, false);
  } catch (err) {
    console.error(err);
    toast.error('فشلت العملية');
  }
};

window.deleteCategoryAdmin = async (catId) => {
  const ok = await showConfirm({ title: 'حذف التصنيف', message: 'هل أنت متأكد من حذف هذا التصنيف نهائياً؟' });
  if (ok) {
    await deleteCategoryTurso(catId);
    if (adminCache.categories) {
      adminCache.categories = adminCache.categories.filter(c => (c._key || c.slug || c.id) !== catId);
    }
    toast.success('تم حذف التصنيف بنجاح');
    switchAdminSection('categories', false);
  }
};

window.editCategoryAdmin = async (catId, currentName, currentIcon) => {
  const modal = showModal({
    title: 'تعديل التصنيف',
    content: `
      <div class="form-group">
        <label class="form-label">اسم التصنيف بالعربية</label>
        <input type="text" id="edit-cat-name" class="form-input" value="${escAttr(currentName)}" required />
      </div>
      <div class="form-group">
        <label class="form-label">الأيقونة (Emoji)</label>
        <input type="text" id="edit-cat-icon" class="form-input" value="${escAttr(currentIcon)}" required />
      </div>
    `,
    buttons: [
      {
        label: 'حفظ التعديلات',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const name = document.getElementById('edit-cat-name')?.value.trim();
          let icon = document.getElementById('edit-cat-icon')?.value.trim() || '📁';
          if (!name) return;

          const existingCats = adminCache.categories || [];
          const normNewName = name.replace(/[\u064B-\u065F\u0670]/g, '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(ال)/, '').replace(/\s+/g, ' ').toLowerCase().trim();
          
          const nameCollision = existingCats.find(c => {
            if ((c._key || c.slug || c.id) === catId) return false;
            const normC = String(c.name || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^(ال)/, '').replace(/\s+/g, ' ').toLowerCase().trim();
            return normC === normNewName || String(c.name || '').trim().toLowerCase() === name.toLowerCase();
          });
          if (nameCollision) {
            toast.warning(`عفواً، يوجد تصنيف آخر مسجل بهذا الاسم بالفعل ("${nameCollision.name}")`);
            return;
          }

          if (icon && icon !== '📁') {
            const iconCollision = existingCats.find(c => (c._key || c.slug || c.id) !== catId && (c.icon || '').trim() === icon);
            if (iconCollision) {
              const autoFix = getBestUnusedCategoryEmoji(name, '', catId);
              if (autoFix.emoji && autoFix.emoji !== '📁') {
                icon = autoFix.emoji;
                document.getElementById('edit-cat-icon').value = autoFix.emoji;
                toast.info(`الأيقونة كانت مستخدمة في "${iconCollision.name}"، تم استبدالها فوراً بأيقونة فريدة (${autoFix.emoji})! اضغط حفظ مجدداً.`);
                return;
              }
            }
          }
          try {
            const updated = {
              id: catId,
              slug: catId,
              name,
              icon
            };
            await saveCategoryTurso(updated);
            if (adminCache.categories) {
              const cat = adminCache.categories.find(c => (c._key || c.slug || c.id) === catId);
              if (cat) { cat.name = name; cat.icon = icon; }
            }
            toast.success('تم تحديث التصنيف وحفظه بنجاح');
            modal.close();
            switchAdminSection('categories', false);
          } catch {
            toast.error('فشل التحديث');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });

  // Auto-detect and replace if typed emoji is already used
  const editIconInput = document.getElementById('edit-cat-icon');
  const checkAndReplaceEditIcon = () => {
    const val = editIconInput?.value?.trim();
    if (val && val !== '📁') {
      const editName = document.getElementById('edit-cat-name')?.value?.trim() || '';
      const check = getBestUnusedCategoryEmoji(editName, val, catId);
      if (check.replaced && check.prevOwner) {
        editIconInput.value = check.emoji;
        toast.info(`الأيقونة (${val}) مستخدمة في تصنيف "${check.prevOwner}"، تم استبدالها فوراً بأيقونة فريدة (${check.emoji}) ✨`);
      }
    }
  };
  editIconInput?.addEventListener('input', checkAndReplaceEditIcon);
  editIconInput?.addEventListener('change', checkAndReplaceEditIcon);
  editIconInput?.addEventListener('blur', checkAndReplaceEditIcon);
};

window.approveCategoryRequest = async (reqId, categoryName) => {
  try {
    const slug = 'cat_' + Date.now().toString(36);
    const assignedIcon = getBestUnusedCategoryEmoji(categoryName, '').emoji || '✨';
    const newCat = {
      id: slug,
      slug,
      name: categoryName,
      nameEn: slug,
      icon: assignedIcon,
      order: Date.now(),
      isActive: true,
      placeCount: 1,
      createdAt: Date.now()
    };
    await saveCategoryTurso(newCat);
    await updateCategoryRequestTurso(reqId, 'approved');
    await dbUpdate(`categoryRequests/${reqId}`, {
      status: 'approved',
      approvedAt: serverTimestamp()
    }).catch(() => {});

    if (adminCache.categories) adminCache.categories.push(newCat);
    if (adminCache.categoryRequests && adminCache.categoryRequests[reqId]) {
      adminCache.categoryRequests[reqId].status = 'approved';
    }

    toast.success(`تم اعتماد تصنيف "${categoryName}" بالأيقونة الفريدة (${assignedIcon}) وإضافته في الدليل بنجاح!`);
    switchAdminSection('categories', false);
  } catch (err) {
    toast.error('فشل الاعتماد');
  }
};

window.editAndApproveCategoryRequest = async (reqId, initialName) => {
  const initialIcon = getBestUnusedCategoryEmoji(initialName, '').emoji || '✨';
  const modal = showModal({
    title: 'تعديل وتفعيل التصنيف المقترح',
    content: `
      <div class="form-group">
        <label class="form-label">اسم التصنيف النهائي</label>
        <input type="text" id="appr-cat-name" class="form-input" value="${escAttr(initialName)}" required />
      </div>
      <div class="form-group">
        <label class="form-label">اختر أيقونة مناسبة</label>
        <input type="text" id="appr-cat-icon" class="form-input" value="${escAttr(initialIcon)}" required />
      </div>
    `,
    buttons: [
      {
        label: 'اعتماد وإضافة للدليل',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const name = document.getElementById('appr-cat-name')?.value.trim();
          let icon = document.getElementById('appr-cat-icon')?.value.trim() || '📁';
          if (!name) return;

          const existingCats = adminCache.categories || [];
          if (icon && icon !== '📁') {
            const iconCollision = existingCats.find(c => (c.icon || '').trim() === icon);
            if (iconCollision) {
              const autoFix = getBestUnusedCategoryEmoji(name, '');
              if (autoFix.emoji && autoFix.emoji !== '📁') {
                icon = autoFix.emoji;
                document.getElementById('appr-cat-icon').value = autoFix.emoji;
                toast.info(`الأيقونة كانت مستخدمة في "${iconCollision.name}"، تم استبدالها فوراً بـ (${autoFix.emoji})! اضغط اعتماد مجدداً.`);
                return;
              }
            }
          }

          try {
            const slug = 'cat_' + Date.now().toString(36);
            const newCat = {
              id: slug,
              slug,
              name,
              nameEn: slug,
              icon,
              order: Date.now(),
              isActive: true,
              placeCount: 1,
              createdAt: Date.now()
            };
            await saveCategoryTurso(newCat);
            await updateCategoryRequestTurso(reqId, 'approved');
            await dbUpdate(`categoryRequests/${reqId}`, {
              status: 'approved',
              finalName: name,
              approvedAt: serverTimestamp()
            }).catch(() => {});

            if (adminCache.categories) adminCache.categories.push(newCat);
            if (adminCache.categoryRequests && adminCache.categoryRequests[reqId]) {
              adminCache.categoryRequests[reqId].status = 'approved';
            }

            toast.success(`تم اعتماد تصنيف "${name}" بنجاح!`);
            modal.close();
            switchAdminSection('categories', false);
          } catch {
            toast.error('فشلت العملية');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });
};

window.rejectCategoryRequest = async (reqId) => {
  const ok = await showConfirm({ title: 'رفض التصنيف', message: 'هل أنت متأكد من رفض هذا التصنيف المقترح؟' });
  if (ok) {
    try {
      await updateCategoryRequestTurso(reqId, 'rejected');
      await dbUpdate(`categoryRequests/${reqId}`, {
        status: 'rejected',
        rejectedAt: serverTimestamp()
      }).catch(() => {});
      if (adminCache.categoryRequests && adminCache.categoryRequests[reqId]) {
        adminCache.categoryRequests[reqId].status = 'rejected';
      }
      toast.info('تم رفض التصنيف المقترح');
      switchAdminSection('categories', false);
    } catch {
      toast.error('فشلت العملية');
    }
  }
};

window.toggleUserStatus = async (uid, newStatus) => {
  try {
    await updateUserTurso(uid, { status: newStatus });
    await dbUpdate(`users/${uid}`, { status: newStatus }).catch(() => {});
    if (adminCache.users && adminCache.users[uid]) {
      adminCache.users[uid].status = newStatus;
    }
    toast.success('تم تحديث حالة المستخدم بنجاح');
    switchAdminSection('users', false);
  } catch (err) {
    toast.error('فشلت العملية');
  }
};

window.adminViewOfferAction = async (offerId) => {
  const offer = adminCache.offers?.[offerId] || (await dbGet(`offers/${offerId}`));
  if (!offer) {
    toast.error('لم يتم العثور على بيانات العرض');
    return;
  }

  const modal = showModal({
    title: `🎁 تفاصيل العرض: ${escHtml(offer.title || '')}`,
    size: 'md',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px;padding:4px">
        ${offer.imageUrl ? `
          <div style="width:100%;height:220px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border);background:var(--surface-2);display:flex;align-items:center;justify-content:center">
            <img src="${escAttr(offer.imageUrl)}" alt="${escAttr(offer.title)}" style="max-width:100%;max-height:100%;object-fit:contain" onerror="this.src='./icons/icon-192x192.png'" />
          </div>
        ` : ''}

        <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:1.15rem;color:var(--text-primary)">${escHtml(offer.title)}</h3>
            <span class="badge ${offer.status === 'active' ? 'badge--success' : 'badge--warning'}">
              ${offer.status === 'active' ? '✓ نشط ومفعل' : 'متوقف'}
            </span>
          </div>

          <div style="font-size:13px;color:var(--text-secondary);line-height:1.6;margin-bottom:12px">
            ${escHtml(offer.description || 'لا يوجد وصف تفصيلي لهذا العرض.')}
          </div>

          <div style="display:flex;align-items:center;gap:14px;padding-top:10px;border-top:1px dashed var(--border);flex-wrap:wrap">
            <div>
              <span style="font-size:12px;color:var(--text-muted)">السعر بعد الخصم: </span>
              <strong style="font-size:1.25rem;color:var(--primary)">${offer.newPrice || 0} ج.م</strong>
            </div>
            ${offer.oldPrice ? `
              <div>
                <span style="font-size:12px;color:var(--text-muted)">السعر الأصلي: </span>
                <span style="text-decoration:line-through;color:var(--text-muted);font-size:1.05rem">${offer.oldPrice} ج.م</span>
              </div>
            ` : ''}
            ${offer.discount ? `
              <span class="badge badge--danger" style="font-weight:700">خصم ${offer.discount}%</span>
            ` : ''}
          </div>
        </div>

        <div style="font-size:12px;color:var(--text-muted);display:flex;justify-content:space-between;padding:0 4px;flex-wrap:wrap;gap:6px">
          <span>🏪 تابع لمكان: <strong>${escHtml(offer.placeName || 'غير محدد')}</strong></span>
          <span>📅 ينتهي في: <strong>${offer.expiresAt ? formatDate(offer.expiresAt) : 'غير محدد'}</strong></span>
        </div>
      </div>
    `,
    buttons: [
      {
        label: '✏️ تعديل هذا العرض',
        type: 'primary',
        onClick: () => {
          modal.close();
          adminEditOfferAction(offerId);
        }
      },
      { label: 'إغلاق', type: 'ghost', closeOnClick: true }
    ]
  });
};

window.adminEditOfferAction = async (offerId) => {
  const offer = adminCache.offers?.[offerId] || (await dbGet(`offers/${offerId}`));
  if (!offer) {
    toast.error('لم يتم العثور على بيانات العرض');
    return;
  }

  const modal = showModal({
    title: `✏️ تعديل العرض: ${escHtml(offer.title || '')}`,
    size: 'md',
    content: `
      <form id="admin-edit-offer-form" onsubmit="return false">
        <div class="form-group">
          <label class="form-label">عنوان العرض <span class="required">*</span></label>
          <input type="text" id="aeo-title" class="form-input" value="${escAttr(offer.title || '')}" required />
        </div>

        <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group">
            <label class="form-label">السعر بعد الخصم (ج.م) <span class="required">*</span></label>
            <input type="number" id="aeo-newPrice" class="form-input" value="${offer.newPrice || ''}" required />
          </div>
          <div class="form-group">
            <label class="form-label">السعر القديم قبل الخصم</label>
            <input type="number" id="aeo-oldPrice" class="form-input" value="${offer.oldPrice || ''}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">رابط صورة العرض (URL)</label>
          <input type="url" id="aeo-imageUrl" class="form-input" value="${escAttr(offer.imageUrl || '')}" placeholder="https://..." style="direction:ltr" />
        </div>

        <div class="form-group">
          <label class="form-label">حالة العرض</label>
          <select id="aeo-status" class="form-select">
            <option value="active" ${offer.status === 'active' ? 'selected' : ''}>نشط ومفعل ✓</option>
            <option value="expired" ${offer.status === 'expired' ? 'selected' : ''}>منتهي الصلاحية</option>
            <option value="disabled" ${offer.status === 'disabled' ? 'selected' : ''}>متوقف مؤقتاً</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">تفاصيل وشروط العرض</label>
          <textarea id="aeo-description" class="form-textarea" rows="3">${escHtml(offer.description || '')}</textarea>
        </div>
      </form>
    `,
    buttons: [
      {
        label: '💾 حفظ تعديلات العرض',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const title = document.getElementById('aeo-title')?.value.trim();
          const newPrice = parseFloat(document.getElementById('aeo-newPrice')?.value);
          const oldPrice = parseFloat(document.getElementById('aeo-oldPrice')?.value) || null;
          const imageUrl = document.getElementById('aeo-imageUrl')?.value.trim();
          const status = document.getElementById('aeo-status')?.value || 'active';
          const description = document.getElementById('aeo-description')?.value.trim();

          if (!title || isNaN(newPrice)) {
            toast.warning('يرجى كتابة عنوان وسعر العرض');
            return;
          }

          let discount = 0;
          if (oldPrice && oldPrice > newPrice) {
            discount = Math.round(((oldPrice - newPrice) / oldPrice) * 100);
          }

          const updates = {
            title,
            newPrice,
            oldPrice,
            discount,
            imageUrl,
            status,
            description,
            updatedAt: serverTimestamp()
          };

          try {
            await dbUpdate(`offers/${offerId}`, updates);
            if (adminCache.offers && adminCache.offers[offerId]) {
              Object.assign(adminCache.offers[offerId], updates);
            }
            toast.success('تم تحديث بيانات العرض بنجاح ✨');
            modal.close();
            switchAdminSection('offers', false);
          } catch (err) {
            toast.error('فشل تحديث العرض: ' + err.message);
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });
};

window.deleteOfferAdmin = async (offerId) => {
  try {
    await dbRemove(`offers/${offerId}`);
    if (adminCache.offers) delete adminCache.offers[offerId];
    toast.success('تم حذف العرض');
    switchAdminSection('offers', false);
  } catch (err) {
    toast.error('فشل الحذف');
  }
};

window.deleteAdAdmin = async (adId) => {
  const cleanId = String(adId || '').trim();
  if (!cleanId || cleanId === 'undefined' || cleanId === 'null') {
    toast.error('معرّف الإعلان غير صحيح');
    return;
  }

  if (!confirm('هل أنت متأكد من حذف هذا الإعلان نهائياً؟')) {
    return;
  }

  try {
    const ad = (adminCache.ads && (adminCache.ads[cleanId] || Object.values(adminCache.ads).find(x => x.id === cleanId || x._id === cleanId))) || null;
    const targetPlaceId = ad?.placeId || ad?.place_id || (!cleanId.startsWith('ad_') ? cleanId : null);

    if (targetPlaceId) {
      try {
        let placeData = (adminCache.places && adminCache.places[targetPlaceId])
          ? { ...adminCache.places[targetPlaceId] }
          : (await getPlace(targetPlaceId).catch(() => null)) || {};
        const updates = {
          isSponsored: false,
          is_sponsored: 0,
          isFeatured: false,
          is_featured: 0,
          sponsoredUntil: null,
          sponsored_until: null
        };
        Object.assign(placeData, updates, { id: targetPlaceId });
        await syncPlaceToWorkerTurso(targetPlaceId, placeData);
        await invalidateLocalPlaceCache(targetPlaceId, placeData.slug);
        if (adminCache.places && adminCache.places[targetPlaceId]) {
          Object.assign(adminCache.places[targetPlaceId], updates);
        }
      } catch (placeErr) {
        console.warn('[deleteAdAdmin] Could not un-sponsor place:', placeErr);
      }
    }
    try {
      await dbRemove(`ads/${cleanId}`);
    } catch (delErr) {
      console.warn('[deleteAdAdmin] dbRemove failed, trying direct POST fallback:', delErr);
      const { tursoFetch } = await import('../../core/db.js');
      await tursoFetch('/api/ads', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', id: cleanId })
      });
    }

    if (adminCache.ads) {
      delete adminCache.ads[cleanId];
      for (const k of Object.keys(adminCache.ads)) {
        if (adminCache.ads[k]?.id === cleanId || adminCache.ads[k]?._id === cleanId || (targetPlaceId && (adminCache.ads[k]?.placeId === targetPlaceId || adminCache.ads[k]?.place_id === targetPlaceId))) {
          delete adminCache.ads[k];
        }
      }
    }

    toast.success('تم حذف الإعلان بنجاح ✓');
    if (typeof switchAdminSection === 'function') {
      switchAdminSection(_currentSection || 'ads', false);
    }
  } catch (err) {
    console.error('[deleteAdAdmin] Error:', err);
    toast.error('فشل حذف الإعلان: ' + (err?.message || 'خطأ في الاتصال'));
  }
};

window.toggleAdActiveAdmin = async (adId, newStatus) => {
  const cleanId = String(adId || '').trim();
  if (!cleanId) return;
  try {
    const ad = (adminCache.ads && (adminCache.ads[cleanId] || Object.values(adminCache.ads).find(x => x.id === cleanId || x._id === cleanId))) || null;
    if (!ad) {
      toast.error('لم يتم العثور على الإعلان');
      return;
    }
    const updated = {
      ...ad,
      id: cleanId,
      isActive: Boolean(newStatus),
      is_active: Boolean(newStatus) ? 1 : 0
    };
    await dbPush('ads', updated);
    if (adminCache.ads) {
      if (adminCache.ads[cleanId]) adminCache.ads[cleanId].isActive = Boolean(newStatus);
      for (const k of Object.keys(adminCache.ads)) {
        if (adminCache.ads[k]?.id === cleanId || adminCache.ads[k]?._id === cleanId) {
          adminCache.ads[k].isActive = Boolean(newStatus);
        }
      }
    }
    toast.success(newStatus ? 'تم تفعيل الإعلان بنجاح ✓' : 'تم إيقاف الإعلان مؤقتاً');
    switchAdminSection('ads', false);
  } catch (err) {
    console.error('[toggleAdActiveAdmin] Error:', err);
    toast.error('فشل تغيير حالة الإعلان: ' + (err?.message || ''));
  }
};

window.editWideStripAdAdmin = (adId) => {
  const cleanId = String(adId || '').trim();
  const ad = (adminCache.ads && (adminCache.ads[cleanId] || Object.values(adminCache.ads).find(x => x.id === cleanId || x._id === cleanId))) || null;
  if (!ad) {
    toast.error('لم يتم العثور على الإعلان');
    return;
  }
  showAddWideStripAdModal(_currentUser, () => switchAdminSection('ads', false), ad);
};

window.showAddWideStripAdModalAction = () => {
  showAddWideStripAdModal(_currentUser, () => switchAdminSection('ads', false));
};

window.adminViewProductAction = async (placeId, productId) => {
  const prod = await dbGet(`products/${placeId}/${productId}`);
  if (!prod) {
    toast.error('لم يتم العثور على بيانات المنتج');
    return;
  }

  const modal = showModal({
    title: `🛍️ تفاصيل المنتج: ${escHtml(prod.name || '')}`,
    size: 'md',
    content: `
      <div style="display:flex;flex-direction:column;gap:14px;padding:4px">
        ${prod.imageUrl ? `
          <div style="width:100%;height:220px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border);background:var(--surface-2);display:flex;align-items:center;justify-content:center">
            <img src="${escAttr(prod.imageUrl)}" alt="${escAttr(prod.name)}" style="max-width:100%;max-height:100%;object-fit:contain" onerror="this.src='./icons/icon-192x192.png'" />
          </div>
        ` : ''}

        <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:1.15rem;color:var(--text-primary)">${escHtml(prod.name)}</h3>
            <span class="badge ${prod.status === 'approved' ? 'badge--success' : 'badge--warning'}">
              ${prod.status === 'approved' ? '✓ معتمد' : '⏳ قيد المراجعة'}
            </span>
          </div>

          ${prod.category ? `<div style="font-size:12px;color:var(--primary);margin-bottom:8px;font-weight:700">🏷️ ${escHtml(prod.category)}</div>` : ''}

          <div style="font-size:13px;color:var(--text-secondary);line-height:1.6;margin-bottom:12px">
            ${escHtml(prod.description || 'لا يوجد وصف تفصيلي لهذا المنتج.')}
          </div>

          <div style="display:flex;align-items:center;gap:14px;padding-top:10px;border-top:1px dashed var(--border);flex-wrap:wrap">
            <div>
              <span style="font-size:12px;color:var(--text-muted)">السعر: </span>
              <strong style="font-size:1.25rem;color:var(--primary)">${prod.price || 0} ج.م</strong>
            </div>
            ${prod.oldPrice ? `
              <div>
                <span style="font-size:12px;color:var(--text-muted)">السعر القديم: </span>
                <span style="text-decoration:line-through;color:var(--text-muted);font-size:1.05rem">${prod.oldPrice} ج.م</span>
              </div>
            ` : ''}
            ${prod.oldPrice && Number(prod.oldPrice) > Number(prod.price) ? `
              <div style="margin-right:auto;background:#ECFDF5;color:#065F46;padding:4px 10px;border-radius:var(--radius-full);font-size:12px;font-weight:800;border:1px solid #A7F3D0">
                💰 وفرت ${Number(prod.oldPrice) - Number(prod.price)} ج.م (خصم ${Math.round(((Number(prod.oldPrice) - Number(prod.price)) / Number(prod.oldPrice)) * 100)}%)
              </div>
            ` : ''}
            <span class="badge ${prod.inStock !== false ? 'badge--published' : 'badge--suspended'}">
              ${prod.inStock !== false ? 'متوفر' : 'غير متوفر'}
            </span>
          </div>
        </div>
      </div>
    `,
    buttons: [
      {
        label: '✏️ تعديل هذا المنتج',
        type: 'primary',
        onClick: () => {
          modal.close();
          adminEditProductAction(placeId, productId);
        }
      },
      { label: 'إغلاق', type: 'ghost', closeOnClick: true }
    ]
  });
};

window.adminEditProductAction = async (placeId, productId) => {
  const prod = await dbGet(`products/${placeId}/${productId}`);
  if (!prod) {
    toast.error('لم يتم العثور على بيانات المنتج');
    return;
  }

  const modal = showModal({
    title: `✏️ تعديل المنتج: ${escHtml(prod.name || '')}`,
    size: 'md',
    content: `
      <form id="admin-edit-prod-form" onsubmit="return false">
        <div class="form-group">
          <label class="form-label">اسم المنتج <span class="required">*</span></label>
          <input type="text" id="aeprod-name" class="form-input" value="${escAttr(prod.name || '')}" required />
        </div>

        <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group">
            <label class="form-label">السعر (ج.م) <span class="required">*</span></label>
            <input type="number" id="aeprod-price" class="form-input" value="${prod.price || ''}" required />
          </div>
          <div class="form-group">
            <label class="form-label">السعر القديم</label>
            <input type="number" id="aeprod-oldPrice" class="form-input" value="${prod.oldPrice || ''}" />
          </div>
        </div>

        <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group">
            <label class="form-label">تصنيف / قسم المنتج</label>
            <input type="text" id="aeprod-category" class="form-input" value="${escAttr(prod.category || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">حالة التوفر</label>
            <select id="aeprod-inStock" class="form-select">
              <option value="true" ${prod.inStock !== false ? 'selected' : ''}>متوفر بالمخزون</option>
              <option value="false" ${prod.inStock === false ? 'selected' : ''}>نفذ من المخزون</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">رابط صورة المنتج (URL)</label>
          <input type="url" id="aeprod-imageUrl" class="form-input" value="${escAttr(prod.imageUrl || '')}" placeholder="https://..." style="direction:ltr" />
        </div>

        <div class="form-group">
          <label class="form-label">حالة الاعتماد والمراجعة</label>
          <select id="aeprod-status" class="form-select">
            <option value="approved" ${prod.status === 'approved' ? 'selected' : ''}>معتمد وظاهر في الدليل ✓</option>
            <option value="pending" ${prod.status === 'pending' ? 'selected' : ''}>قيد المراجعة ⏳</option>
            <option value="rejected" ${prod.status === 'rejected' ? 'selected' : ''}>مرفوض ✕</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">وصف تفاصيل ومواصفات المنتج</label>
          <textarea id="aeprod-description" class="form-textarea" rows="3">${escHtml(prod.description || '')}</textarea>
        </div>
      </form>
    `,
    buttons: [
      {
        label: '💾 حفظ تعديلات المنتج',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const name = document.getElementById('aeprod-name')?.value.trim();
          const price = parseFloat(document.getElementById('aeprod-price')?.value);
          const oldPrice = parseFloat(document.getElementById('aeprod-oldPrice')?.value) || null;
          const category = document.getElementById('aeprod-category')?.value.trim();
          const inStock = document.getElementById('aeprod-inStock')?.value === 'true';
          const imageUrl = document.getElementById('aeprod-imageUrl')?.value.trim();
          const status = document.getElementById('aeprod-status')?.value || 'approved';
          const description = document.getElementById('aeprod-description')?.value.trim();

          if (!name || isNaN(price)) {
            toast.warning('يرجى كتابة اسم وسعر المنتج');
            return;
          }

          const updates = {
            name,
            price,
            oldPrice,
            category,
            inStock,
            imageUrl,
            status,
            isApproved: status === 'approved',
            description,
            updatedAt: serverTimestamp()
          };

          try {
            await dbUpdate(`products/${placeId}/${productId}`, updates);
            toast.success('تم تحديث بيانات المنتج بنجاح ✨');
            modal.close();
            switchAdminSection('products', false);
          } catch (err) {
            toast.error('فشل تحديث المنتج: ' + err.message);
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });
};

window.deleteProductAdmin = async (placeId, productId) => {
  const ok = await showConfirm({ title: 'حذف المنتج', message: 'هل أنت متأكد من حذف هذا المنتج نهائياً؟' });
  if (ok) {
    try {
      await dbRemove(`products/${placeId}/${productId}`);
      await dbIncrement(`places/${placeId}/productCount`, -1).catch(() => {});
      toast.success('تم حذف المنتج');
      switchAdminSection('products', false);
    } catch {
      toast.error('فشل الحذف');
    }
  }
};
}

// ─────────────────────────────────────────────────────────────────────────
//  SERVICES HUB & LIVE CRAFTSMEN FULL CRUD (إدارة طلبات الخدمات والمتاحين)
// ─────────────────────────────────────────────────────────────────────────
async function renderAdminServicesHub($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  try {
    const [requests, craftsmen] = await Promise.all([
      fetchServiceRequests({ status: 'all', limit: 100 }),
      fetchLiveCraftsmen({ all: true })
    ]);

    let activeTab = 'requests'; // 'requests' or 'craftsmen'
    let statusFilter = 'all';
    let searchQuery = '';

    function renderUI() {
      const openCount = requests.filter(r => r.status === 'open').length;
      const closedCount = requests.filter(r => r.status === 'closed').length;
      const activeCraftsmenCount = craftsmen.filter(c => c.isAvailableNow && (c.remainingMinutes > 0 || c.availableUntil > Date.now())).length;

      // Filter requests
      const filteredRequests = requests.filter(r => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (searchQuery) {
          const q = normalizeArabic(searchQuery.toLowerCase());
          const hay = normalizeArabic(`${r.title} ${r.category} ${r.village} ${r.userName} ${r.userPhone || ''} ${r.rawUserPhone || ''}`.toLowerCase());
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      $container.innerHTML = `
        <div class="admin-fade-in">
          <!-- Section Header -->
          <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:22px">
            <div>
              <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:900;display:flex;align-items:center;gap:10px">
                <span style="color:#F5A623">⚡</span>
                <span>إدارة طلبات الخدمات والمتاحين الآن</span>
              </h1>
              <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
                التحكم الكامل: مراجعة وتعديل وحذف طلبات أهالي المنزلة والمطرية، والتحكم بالفنيين المتاحين للطوارئ فوراً
              </div>
            </div>

            <div style="display:flex;gap:8px">
              ${activeTab === 'craftsmen' ? `
                <button type="button" id="btn-admin-add-craftsman" class="btn btn-primary" style="border-radius:12px;font-weight:800;gap:6px">
                  <span>➕</span>
                  <span>إضافة فني متاح الآن</span>
                </button>
              ` : `
                <button type="button" id="btn-admin-add-request" class="btn btn-primary" style="border-radius:12px;font-weight:800;gap:6px">
                  <span>➕</span>
                  <span>إضافة طلب خدمة جديد</span>
                </button>
              `}
            </div>
          </div>

          <!-- Quick Stats Grid -->
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;margin-bottom:22px">
            <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid rgba(255,255,255,0.1)">
              <div style="font-size:12.5px;color:rgba(255,255,255,0.6);margin-bottom:6px;font-weight:700">📢 إجمالي طلبات الخدمات</div>
              <div style="font-size:1.8rem;font-weight:900;color:#fff">${requests.length}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid rgba(245,158,11,0.3)">
              <div style="font-size:12.5px;color:#F5A623;margin-bottom:6px;font-weight:700">🟢 طلبات قيد البحث عن فني</div>
              <div style="font-size:1.8rem;font-weight:900;color:#F5A623">${openCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid rgba(16,185,129,0.3)">
              <div style="font-size:12.5px;color:#10B981;margin-bottom:6px;font-weight:700">✓ تم الاتفاق وإنجاز الخدمة</div>
              <div style="font-size:1.8rem;font-weight:900;color:#10B981">${closedCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid rgba(56,189,248,0.3)">
              <div style="font-size:12.5px;color:#38BDF8;margin-bottom:6px;font-weight:700">🔧 فنيون متاحون للطوارئ الآن</div>
              <div style="font-size:1.8rem;font-weight:900;color:#38BDF8">${activeCraftsmenCount}</div>
            </div>
          </div>

          <!-- Primary Navigation Tabs -->
          <div style="display:flex;gap:10px;border-bottom:2px solid rgba(255,255,255,0.1);padding-bottom:12px;margin-bottom:20px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm ${activeTab === 'requests' ? 'btn-primary' : 'btn-ghost'}" id="tab-nav-requests" style="border-radius:12px;font-weight:800;padding:8px 18px">
              <span>📢</span>
              <span>طلبات الخدمات الجارية (${requests.length})</span>
            </button>
            <button type="button" class="btn btn-sm ${activeTab === 'craftsmen' ? 'btn-primary' : 'btn-ghost'}" id="tab-nav-craftsmen" style="border-radius:12px;font-weight:800;padding:8px 18px">
              <span>⚡</span>
              <span>مين متاح ييجي دلوقتي؟ (${craftsmen.length})</span>
            </button>
          </div>

          <!-- TAB 1: SERVICE REQUESTS CONTENT -->
          ${activeTab === 'requests' ? `
            <div style="background:#0F273D;border-radius:18px;padding:20px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 8px 30px rgba(0,0,0,0.25)">
              
              <!-- Filter & Search Toolbar -->
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px">
                <div style="display:flex;gap:6px">
                  <button type="button" class="btn btn-sm ${statusFilter === 'all' ? 'btn-primary' : 'btn-outline'} btn-req-filter" data-filter="all" style="border-radius:8px;font-size:12px">الكل (${requests.length})</button>
                  <button type="button" class="btn btn-sm ${statusFilter === 'open' ? 'btn-primary' : 'btn-outline'} btn-req-filter" data-filter="open" style="border-radius:8px;font-size:12px;color:#F5A623">قيد البحث (${openCount})</button>
                  <button type="button" class="btn btn-sm ${statusFilter === 'closed' ? 'btn-primary' : 'btn-outline'} btn-req-filter" data-filter="closed" style="border-radius:8px;font-size:12px;color:#10B981">تم الاتفاق (${closedCount})</button>
                </div>

                <div style="display:flex;align-items:center;gap:8px">
                  <input type="text" id="admin-search-requests" class="form-input" placeholder="🔍 بحث في الطلبات، الاسم، الهاتف..." value="${escAttr(searchQuery)}" style="width:240px;font-size:12.5px;padding:6px 12px;margin:0" />
                </div>
              </div>

              <!-- Requests Table -->
              <div class="table-responsive" style="overflow-x:auto">
                <table class="dashboard-table" style="width:100%;text-align:right">
                  <thead>
                    <tr>
                      <th>عنوان الطلب / الفئة</th>
                      <th>صاحب الطلب / الهاتف</th>
                      <th>المنطقة / التوقيت</th>
                      <th>الحالة</th>
                      <th>التاريخ</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredRequests.length === 0 ? `
                      <tr>
                        <td colspan="6" style="text-align:center;padding:30px;color:rgba(255,255,255,0.5)">لا توجد طلبات تطابق الفلتر الحالي</td>
                      </tr>
                    ` : filteredRequests.map(r => `
                      <tr>
                        <td>
                          <div style="font-weight:800;color:#fff;font-size:13.5px">${escHtml(r.title)}</div>
                          <div style="font-size:11.5px;color:#38BDF8">🔧 ${escHtml(r.category)}</div>
                          ${r.description ? `<div style="font-size:11px;color:rgba(255,255,255,0.6);margin-top:2px;max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(r.description)}</div>` : ''}
                        </td>
                        <td>
                          <div style="font-weight:700;color:#fff">${escHtml(r.userName || 'مواطن')}</div>
                          <div style="font-size:12px;direction:ltr;text-align:right;color:#F5A623;font-family:monospace;font-weight:800">
                            <a href="tel:${escAttr(r.rawUserPhone || r.userPhone || '')}" style="color:#F5A623;text-decoration:underline">${escHtml(r.rawUserPhone || r.userPhone || 'غير متوفر')}</a>
                          </div>
                        </td>
                        <td>
                          <div style="color:rgba(255,255,255,0.9);font-size:12.5px">📍 ${escHtml(r.village)}</div>
                          <div style="color:#38BDF8;font-size:11.5px;font-weight:700">⏰ نُشر: ${formatPublishTime(r.createdAt || r.created_at)}</div>
                          ${r.timing && r.timing !== 'الآن' ? `<div style="color:#F5A623;font-size:11px">⚡ المطلوب: ${escHtml(r.timing)}</div>` : ''}
                        </td>
                        <td>
                          <span class="badge" style="background:${r.status === 'open' ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.2)'};color:${r.status === 'open' ? '#F5A623' : '#10B981'};border:1px solid ${r.status === 'open' ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.4)'};border-radius:8px;padding:3px 8px;font-size:11px;font-weight:800">
                            ${r.status === 'open' ? '🟢 قيد البحث' : '✓ تم الاتفاق'}
                          </span>
                        </td>
                        <td style="font-size:11.5px;color:rgba(255,255,255,0.8)" title="${escAttr(formatFullDateTime(r.createdAt || r.created_at))}">
                          ${formatPublishTime(r.createdAt || r.created_at)}
                        </td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn btn-sm btn-outline btn-edit-request" data-id="${escAttr(r.id)}" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#38BDF8;border-color:#38BDF8" title="تعديل تفاصيل الطلب">
                              ✏️ تعديل
                            </button>
                            <button type="button" class="btn btn-sm btn-outline btn-toggle-req-status" data-id="${escAttr(r.id)}" data-status="${escAttr(r.status)}" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:${r.status === 'open' ? '#10B981' : '#F5A623'};border-color:${r.status === 'open' ? '#10B981' : '#F5A623'}" title="تبديل الحالة">
                              ${r.status === 'open' ? '✓ إغلاق' : '↺ إعادة فتح'}
                            </button>
                            <button type="button" class="btn btn-sm btn-outline btn-delete-request" data-id="${escAttr(r.id)}" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#EF4444;border-color:#EF4444" title="حذف نهائي">
                              🗑️ حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : `
            <!-- TAB 2: LIVE ON-CALL CRAFTSMEN CONTENT -->
            <div style="background:#0F273D;border-radius:18px;padding:20px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 8px 30px rgba(0,0,0,0.25)">
              
              <div class="table-responsive" style="overflow-x:auto">
                <table class="dashboard-table" style="width:100%;text-align:right">
                  <thead>
                    <tr>
                      <th>اسم الفني / المهنة</th>
                      <th>الهاتف / واتساب</th>
                      <th>الكشفية / الوصول</th>
                      <th>قرى التغطية</th>
                      <th>حالة التوفر</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${craftsmen.length === 0 ? `
                      <tr>
                        <td colspan="6" style="text-align:center;padding:30px;color:rgba(255,255,255,0.5)">لا يوجد فنيون مسجلون حالياً</td>
                      </tr>
                    ` : craftsmen.map(c => {
                      const isActive = c.isAvailableNow && (c.remainingMinutes > 0 || c.availableUntil > Date.now());
                      const hoursLeft = Math.floor((c.remainingMinutes || 0) / 60);
                      const minsLeft = (c.remainingMinutes || 0) % 60;
                      const timeStr = hoursLeft > 0 ? `${hoursLeft}س و${minsLeft}د` : `${minsLeft} دقيقة`;
                      const villagesStr = Array.isArray(c.coverageVillages) ? c.coverageVillages.join('، ') : 'المنزلة وقراها';

                      return `
                        <tr>
                          <td>
                            <div style="font-weight:800;color:#fff;font-size:13.5px">${escHtml(c.craftsmanName)}</div>
                            <div style="font-size:12px;color:#34D399;font-weight:700">🔧 ${escHtml(c.professionName)}</div>
                          </td>
                          <td>
                            <div style="font-size:12.5px;color:#fff;direction:ltr;text-align:right;font-family:monospace">
                              <a href="tel:${escAttr(c.phone || '')}" style="color:#fff">${escHtml(c.phone || 'غير مسجل')}</a>
                            </div>
                            ${c.whatsapp ? `
                              <div style="font-size:11px;color:#10B981">💬 واتساب: ${escHtml(c.whatsapp)}</div>
                            ` : ''}
                          </td>
                          <td>
                            <div style="font-size:12px;color:#F5A623">💵 ${escHtml(c.inspectionFee || 'حسب الاتفاق')}</div>
                            <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">🚀 ~${c.etaMinutes || 30} دقيقة</div>
                          </td>
                          <td style="font-size:12px;color:rgba(255,255,255,0.8);max-width:200px">
                            ${escHtml(villagesStr)}
                          </td>
                          <td>
                            ${isActive ? `
                              <span class="badge" style="background:rgba(16,185,129,0.2);color:#10B981;border:1px solid rgba(16,185,129,0.4);border-radius:8px;padding:3px 8px;font-size:11px;font-weight:800">
                                🟢 متاح الآن (باقي ${timeStr})
                              </span>
                            ` : `
                              <span class="badge" style="background:rgba(255,255,255,0.1);color:rgba(255,255,255,0.5);border-radius:8px;padding:3px 8px;font-size:11px">
                                ⚪ غير متاح حالياً
                              </span>
                            `}
                          </td>
                          <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap">
                              <button type="button" class="btn btn-sm btn-outline btn-edit-craftsman" data-id="${escAttr(c.id)}" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#38BDF8;border-color:#38BDF8" title="تعديل بيانات الفني">
                                ✏️ تعديل
                              </button>
                              ${isActive ? `
                                <button type="button" class="btn btn-sm btn-outline btn-toggle-craftsman-avail" data-id="${escAttr(c.id)}" data-avail="0" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#F5A623;border-color:#F5A623" title="إنهاء التوفر فوراً">
                                  ⏹️ إيقاف
                                </button>
                              ` : `
                                <button type="button" class="btn btn-sm btn-outline btn-toggle-craftsman-avail" data-id="${escAttr(c.id)}" data-avail="1" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#10B981;border-color:#10B981" title="تفعيل لساعتين">
                                  ▶️ تفعيل
                                </button>
                              `}
                              <button type="button" class="btn btn-sm btn-outline btn-delete-craftsman" data-id="${escAttr(c.id)}" style="padding:4px 8px;font-size:11.5px;border-radius:8px;color:#EF4444;border-color:#EF4444" title="حذف نهائي">
                                🗑️ حذف
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `}
        </div>
      `;

      attachListeners();
    }

    function attachListeners() {
      // Tab switcher
      document.getElementById('tab-nav-requests')?.addEventListener('click', () => {
        activeTab = 'requests';
        renderUI();
      });
      document.getElementById('tab-nav-craftsmen')?.addEventListener('click', () => {
        activeTab = 'craftsmen';
        renderUI();
      });

      // Filter chips
      document.querySelectorAll('.btn-req-filter').forEach(btn => {
        btn.addEventListener('click', () => {
          statusFilter = btn.getAttribute('data-filter');
          renderUI();
        });
      });

      // Search input
      const searchInput = document.getElementById('admin-search-requests');
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          searchQuery = e.target.value;
          renderUI();
          const nextInput = document.getElementById('admin-search-requests');
          if (nextInput) {
            nextInput.focus();
            nextInput.selectionStart = nextInput.selectionEnd = nextInput.value.length;
          }
        });
      }

      // Add Request Button
      document.getElementById('btn-admin-add-request')?.addEventListener('click', () => {
        openNeedServiceModal(() => renderAdminServicesHub($container));
      });

      // Add Craftsman Button
      document.getElementById('btn-admin-add-craftsman')?.addEventListener('click', () => {
        openCraftsmanLiveToggleModal(() => renderAdminServicesHub($container));
      });

      // Edit Request
      document.querySelectorAll('.btn-edit-request').forEach(btn => {
        btn.addEventListener('click', () => {
          const reqId = btn.getAttribute('data-id');
          const req = requests.find(r => r.id === reqId);
          if (req) openAdminEditRequestModal(req, () => renderAdminServicesHub($container));
        });
      });

      // Toggle Request Status
      document.querySelectorAll('.btn-toggle-req-status').forEach(btn => {
        btn.addEventListener('click', async () => {
          const reqId = btn.getAttribute('data-id');
          const currentStatus = btn.getAttribute('data-status');
          const nextStatus = currentStatus === 'open' ? 'closed' : 'open';
          btn.disabled = true;
          try {
            if (nextStatus === 'closed') {
              await closeServiceRequest(reqId);
            } else {
              await updateServiceRequest(reqId, { status: 'open' });
            }
            toast.success('تم تحديث حالة الطلب بنجاح');
            await renderAdminServicesHub($container);
          } catch (err) {
            toast.error('تعذر تحديث الحالة');
            btn.disabled = false;
          }
        });
      });

      // Delete Request
      document.querySelectorAll('.btn-delete-request').forEach(btn => {
        btn.addEventListener('click', async () => {
          const reqId = btn.getAttribute('data-id');
          if (!confirm('هل أنت متأكد من رغبتك في حذف طلب الخدمة نهائياً من قاعدة البيانات؟')) return;
          btn.disabled = true;
          try {
            const res = await deleteServiceRequest(reqId);
            if (res?.success) {
              toast.success('تم حذف الطلب بنجاح');
              await renderAdminServicesHub($container);
            } else {
              toast.error(res?.error || 'فشل حذف الطلب');
              btn.disabled = false;
            }
          } catch (err) {
            toast.error('فشل في الاتصال');
            btn.disabled = false;
          }
        });
      });

      // Edit Craftsman
      document.querySelectorAll('.btn-edit-craftsman').forEach(btn => {
        btn.addEventListener('click', () => {
          const cId = btn.getAttribute('data-id');
          const craftsman = craftsmen.find(c => c.id === cId);
          if (craftsman) openAdminEditCraftsmanModal(craftsman, () => renderAdminServicesHub($container));
        });
      });

      // Toggle Craftsman Availability
      document.querySelectorAll('.btn-toggle-craftsman-avail').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cId = btn.getAttribute('data-id');
          const isAvail = btn.getAttribute('data-avail') === '1';
          btn.disabled = true;
          try {
            await updateCraftsmanLive(cId, {
              isAvailableNow: isAvail,
              hoursAvailable: isAvail ? 4 : 0
            });
            toast.success(isAvail ? 'تم تفعيل توفر الفني' : 'تم إيقاف توفر الفني');
            await renderAdminServicesHub($container);
          } catch (err) {
            toast.error('فشل تحديث توفر الفني');
            btn.disabled = false;
          }
        });
      });

      // Delete Craftsman
      document.querySelectorAll('.btn-delete-craftsman').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cId = btn.getAttribute('data-id');
          if (!confirm('هل أنت متأكد من رغبتك في حذف هذا الفني من قائمة المتاحين؟')) return;
          btn.disabled = true;
          try {
            const res = await deleteCraftsmanLive(cId);
            if (res?.success) {
              toast.success('تم حذف الفني بنجاح');
              await renderAdminServicesHub($container);
            } else {
              toast.error(res?.error || 'فشل الحذف');
              btn.disabled = false;
            }
          } catch (err) {
            toast.error('فشل في الاتصال');
            btn.disabled = false;
          }
        });
      });
    }

    renderUI();

  } catch (err) {
    console.error('[AdminServicesHub] render error:', err);
    $container.innerHTML = `
      <div class="empty-state" style="margin-top:60px">
        <span class="empty-state__icon">⚠️</span>
        <h3>تعذر تحميل بيانات الخدمات والمتاحين</h3>
        <p style="color:var(--danger);max-width:440px;margin:.5rem auto">${escHtml(err.message || 'حدث خطأ غير متوقع')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()" style="margin-top:16px">إعادة المحاولة</button>
      </div>
    `;
  }
}

// ── Admin Modal: Edit Service Request ──
function openAdminEditRequestModal(req, onSave) {
  showModal({
    title: `تعديل طلب الخدمة #${req.id}`,
    size: 'md',
    content: `
      <form id="admin-edit-req-form" style="display:flex;flex-direction:column;gap:14px;text-align:right">
        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">عنوان الطلب *</label>
          <input type="text" id="edit-req-title" required class="form-control" value="${escAttr(req.title)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">التصنيف *</label>
            <input type="text" id="edit-req-cat" required class="form-control" value="${escAttr(req.category)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">المنطقة / القرية *</label>
            <input type="text" id="edit-req-village" required class="form-control" value="${escAttr(req.village)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">التوقيت المفضل</label>
            <input type="text" id="edit-req-timing" class="form-control" value="${escAttr(req.timing || 'الآن')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">حالة الطلب</label>
            <select id="edit-req-status" class="form-control" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1">
              <option value="open" ${req.status === 'open' ? 'selected' : ''}>🟢 قيد البحث (مفتوح)</option>
              <option value="closed" ${req.status === 'closed' ? 'selected' : ''}>✓ تم الاتفاق (مغلق)</option>
            </select>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">اسم صاحب الطلب</label>
            <input type="text" id="edit-req-username" class="form-control" value="${escAttr(req.userName || '')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">رقم الهاتف *</label>
            <input type="tel" id="edit-req-phone" required class="form-control" value="${escAttr(req.rawUserPhone || req.userPhone || '')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
        </div>

        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">التفاصيل والشرح</label>
          <textarea id="edit-req-desc" rows="3" class="form-control" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1">${escHtml(req.description || '')}</textarea>
        </div>

        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" id="btn-save-req" class="btn btn-primary" style="flex:2;padding:12px;border-radius:10px;font-weight:800">
            💾 حفظ التعديلات
          </button>
          <button type="button" class="btn btn-ghost" onclick="document.querySelector('.modal-overlay')?.remove()" style="flex:1">
            إلغاء
          </button>
        </div>
      </form>
    `
  });

  document.getElementById('admin-edit-req-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-save-req');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري الحفظ...'; }

    try {
      const payload = {
        title: document.getElementById('edit-req-title')?.value.trim(),
        category: document.getElementById('edit-req-cat')?.value.trim(),
        village: document.getElementById('edit-req-village')?.value.trim(),
        timing: document.getElementById('edit-req-timing')?.value.trim(),
        status: document.getElementById('edit-req-status')?.value,
        userName: document.getElementById('edit-req-username')?.value.trim(),
        userPhone: document.getElementById('edit-req-phone')?.value.trim(),
        description: document.getElementById('edit-req-desc')?.value.trim()
      };

      const res = await updateServiceRequest(req.id, payload);
      if (res?.success) {
        toast.success('تم حفظ تعديلات الطلب بنجاح');
        document.querySelector('.modal-overlay')?.remove();
        if (typeof onSave === 'function') onSave();
      } else {
        toast.error(res?.error || 'فشل الحفظ');
      }
    } catch (err) {
      toast.error('حدث خطأ في الاتصال');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💾 حفظ التعديلات'; }
    }
  });
}

// ── Admin Modal: Edit Craftsman ──
function openAdminEditCraftsmanModal(c, onSave) {
  const villagesStr = Array.isArray(c.coverageVillages) ? c.coverageVillages.join('، ') : (c.coverageVillages || 'المنزلة');

  showModal({
    title: `تعديل بيانات الفني: ${c.craftsmanName}`,
    size: 'md',
    content: `
      <form id="admin-edit-craftsman-form" style="display:flex;flex-direction:column;gap:14px;text-align:right">
        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">اسم الفني أو الورشة *</label>
          <input type="text" id="edit-c-name" required class="form-control" value="${escAttr(c.craftsmanName)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
        </div>

        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">المهنة والتخصص *</label>
          <input type="text" id="edit-c-prof" required class="form-control" value="${escAttr(c.professionName)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">رقم الهاتف للاتصال *</label>
            <input type="tel" id="edit-c-phone" required class="form-control" value="${escAttr(c.phone || '')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">رقم واتساب</label>
            <input type="tel" id="edit-c-whatsapp" class="form-control" value="${escAttr(c.whatsapp || c.phone || '')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">تكلفة المعاينة/الكشف</label>
            <input type="text" id="edit-c-fee" class="form-control" value="${escAttr(c.inspectionFee || '')}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">وقت الوصول التقديري (بالدقائق)</label>
            <input type="number" id="edit-c-eta" class="form-control" value="${c.etaMinutes || 30}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
          </div>
        </div>

        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">قرى ومناطق التغطية (مفصولة بفواصل)</label>
          <input type="text" id="edit-c-villages" class="form-control" value="${escAttr(villagesStr)}" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1" />
        </div>

        <div>
          <label style="display:block;font-weight:700;font-size:0.88rem;margin-bottom:6px">حالة التوفر وتمديد الوقت</label>
          <select id="edit-c-avail" class="form-control" style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1">
            <option value="keep">الإبقاء على الحالة الحالية</option>
            <option value="renew_2">تفعيل / تمديد التوفر لمدة 2 ساعة من الآن</option>
            <option value="renew_4">تفعيل / تمديد التوفر لمدة 4 ساعات من الآن</option>
            <option value="renew_8">تفعيل / تمديد التوفر لمدة 8 ساعات من الآن</option>
            <option value="offline">إيقاف التوفر الآن (غير متاح)</option>
          </select>
        </div>

        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" id="btn-save-craftsman" class="btn btn-primary" style="flex:2;padding:12px;border-radius:10px;font-weight:800">
            💾 حفظ بيانات الفني
          </button>
          <button type="button" class="btn btn-ghost" onclick="document.querySelector('.modal-overlay')?.remove()" style="flex:1">
            إلغاء
          </button>
        </div>
      </form>
    `
  });

  document.getElementById('admin-edit-craftsman-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-save-craftsman');
    if (btn) { btn.disabled = true; btn.textContent = 'جاري الحفظ...'; }

    try {
      const availChoice = document.getElementById('edit-c-avail')?.value;
      const payload = {
        craftsmanName: document.getElementById('edit-c-name')?.value.trim(),
        professionName: document.getElementById('edit-c-prof')?.value.trim(),
        phone: document.getElementById('edit-c-phone')?.value.trim(),
        whatsapp: document.getElementById('edit-c-whatsapp')?.value.trim(),
        inspectionFee: document.getElementById('edit-c-fee')?.value.trim(),
        etaMinutes: Number(document.getElementById('edit-c-eta')?.value || 30),
        coverageVillages: (document.getElementById('edit-c-villages')?.value || '')
          .split(/[,،]/)
          .map(v => v.trim())
          .filter(Boolean)
      };

      if (availChoice === 'offline') {
        payload.isAvailableNow = false;
      } else if (availChoice === 'renew_2') {
        payload.isAvailableNow = true;
        payload.hoursAvailable = 2;
      } else if (availChoice === 'renew_4') {
        payload.isAvailableNow = true;
        payload.hoursAvailable = 4;
      } else if (availChoice === 'renew_8') {
        payload.isAvailableNow = true;
        payload.hoursAvailable = 8;
      }

      const res = await updateCraftsmanLive(c.id, payload);
      if (res?.success) {
        toast.success('تم تحديث بيانات الفني بنجاح');
        document.querySelector('.modal-overlay')?.remove();
        if (typeof onSave === 'function') onSave();
      } else {
        toast.error(res?.error || 'فشل تحديث البيانات');
      }
    } catch (err) {
      toast.error('حدث خطأ في الاتصال');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💾 حفظ بيانات الفني'; }
    }
  });
}

// ── Utils ──
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escAttr(str) {
  if (!str) return '';
  return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Setup a Live Search input linked to a Place <select> dropdown
 * Supports filtering by Arabic text, Egyptian dialect normalization, and phone numbers.
 * Also manages real-time match count badges and a visual preview card.
 */
function setupPlaceLiveSearch({
  searchInputId,
  selectElementId,
  matchCountId,
  previewCardId,
  totalCount = 0,
  onSelectCallback = null
}) {
  const searchInput = document.getElementById(searchInputId);
  const selectEl = document.getElementById(selectElementId);
  const matchCountEl = matchCountId ? document.getElementById(matchCountId) : null;
  const previewCard = previewCardId ? document.getElementById(previewCardId) : null;

  function updatePreview() {
    if (!previewCard || !selectEl) return;
    const opt = selectEl.selectedOptions ? selectEl.selectedOptions[0] : null;
    if (!opt || !opt.value) {
      previewCard.style.display = 'none';
      return;
    }
    previewCard.style.display = 'flex';
    const name = opt.dataset.name || opt.textContent.trim();
    const cat = opt.dataset.cat || '';
    const area = opt.dataset.area || '';
    const phone = opt.dataset.phone || '';
    const img = opt.dataset.img || '';

    const nameEl = previewCard.querySelector('.place-preview-name');
    const metaEl = previewCard.querySelector('.place-preview-meta');
    const imgEl = previewCard.querySelector('.place-preview-img');

    if (nameEl) nameEl.textContent = name;
    if (metaEl) {
      const parts = [];
      if (cat) parts.push(cat);
      if (area) parts.push(area);
      if (phone) parts.push(`📞 ${phone}`);
      metaEl.textContent = parts.join(' • ');
    }
    if (imgEl) {
      if (img) {
        imgEl.innerHTML = `<img src="${escAttr(img)}" style="width:100%;height:100%;object-fit:cover" onerror="this.parentElement.innerHTML='🏢'" />`;
      } else {
        imgEl.innerHTML = '🏢';
      }
    }
  }

  selectEl?.addEventListener('change', () => {
    updatePreview();
    if (onSelectCallback) onSelectCallback(selectEl.value, selectEl.selectedOptions ? selectEl.selectedOptions[0] : null);
  });

  searchInput?.addEventListener('input', (e) => {
    const q = e.target.value.trim();
    const qNorm = normalizeArabic(q);
    const qPhone = normalizePhoneNumber(q);
    let matchedCount = 0;
    let firstMatchedId = null;

    Array.from(selectEl.options).forEach((opt, idx) => {
      if (idx === 0) return; // Keep placeholder option
      const name = opt.dataset.name || opt.textContent || '';
      const cat = opt.dataset.cat || '';
      const area = opt.dataset.area || '';
      const phone = opt.dataset.phone || '';
      const fullText = `${name} ${cat} ${area} ${phone}`;

      let match = !q;
      if (q) {
        if (arabicMatch(fullText, q)) match = true;
        else if (normalizeArabic(fullText).includes(qNorm)) match = true;
        else if (qPhone && phone && normalizePhoneNumber(phone).includes(qPhone)) match = true;
      }

      opt.hidden = !match;
      opt.style.display = match ? 'block' : 'none';
      if (match) {
        matchedCount++;
        if (!firstMatchedId) firstMatchedId = opt.value;
      }
    });

    if (matchCountEl) {
      matchCountEl.textContent = q ? `${matchedCount} مطابق للبحث` : `${totalCount || (selectEl.options.length - 1)} مكان متاح`;
    }

    if (q && matchedCount > 0 && firstMatchedId) {
      selectEl.value = firstMatchedId;
      updatePreview();
      if (onSelectCallback) onSelectCallback(selectEl.value, selectEl.selectedOptions ? selectEl.selectedOptions[0] : null);
    } else if (q && matchedCount === 0) {
      selectEl.value = '';
      updatePreview();
      if (onSelectCallback) onSelectCallback('', null);
    }
  });

  // Initial preview
  updatePreview();
}


// ─────────────────────────────────────────────────────────────────────────
//  LIVE NEWS & COMMUNITY PULSE FULL CRUD (إدارة المنزلة والمطرية الآن)
// ─────────────────────────────────────────────────────────────────────────
async function renderAdminLiveNews($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  const [pendingNews, publishedNews] = await Promise.all([
    getPendingLiveNews(),
    getPublishedLiveNews({ limit: 60 })
  ]);

  $container.innerHTML = `
    <div class="admin-fade-in">
      <!-- Section Header -->
      <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:22px">
        <div>
          <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:800;display:flex;align-items:center;gap:10px">
            <span style="color:#F5A623">🔥</span>
            <span>إدارة قسم (المنزلة والمطرية الآن)</span>
            ${pendingNews.length > 0 ? `<span class="badge" style="background:#EF4444;color:#fff;font-size:12px;font-weight:800;padding:3px 10px;border-radius:9999px;box-shadow:0 0 10px rgba(239,68,68,0.5)">${pendingNews.length} بانتظار الموافقة</span>` : ''}
          </h1>
          <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
            التحكم الكامل: نشر تنبيهات رسمية، تعديل وحذف الأخبار، ومراجعة تقارير المواطنين الحية
          </div>
        </div>

        <button type="button" id="btn-admin-post-live-news" class="btn btn-primary" style="background:linear-gradient(135deg,#F5A623,#D97706);color:#0B1E30;font-weight:800;border:none;border-radius:12px;padding:10px 20px;font-size:13.5px;box-shadow:0 4px 15px rgba(245,166,35,0.3);gap:8px">
          <span>📢</span>
          <span>نشر خبر / تنبيه رسمي عاجل</span>
        </button>
      </div>

      <!-- Quick Stats Grid -->
      <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;margin-bottom:24px">
        <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid ${pendingNews.length > 0 ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.1)'}">
          <div style="font-size:12.5px;color:${pendingNews.length > 0 ? '#EF4444' : 'rgba(255,255,255,0.6)'};margin-bottom:6px;font-weight:700">⏳ طلبات تنتظر مراجعتك والاعتماد</div>
          <div style="font-size:2rem;font-weight:900;color:${pendingNews.length > 0 ? '#EF4444' : '#fff'}">${pendingNews.length}</div>
        </div>
        <div class="stat-card" style="background:#0F273D;padding:18px;border-radius:16px;border:1.5px solid rgba(255,255,255,0.1)">
          <div style="font-size:12.5px;color:rgba(255,255,255,0.6);margin-bottom:6px;font-weight:700">🟢 أخبار وتحديثات منشورة على الموقع</div>
          <div style="font-size:2rem;font-weight:900;color:#10B981">${publishedNews.length}</div>
        </div>
      </div>

      <!-- 1. Pending Approvals Section -->
      ${pendingNews.length > 0 ? `
        <div style="margin-bottom:28px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px">
            <span style="font-size:20px">⏳</span>
            <h2 style="font-size:16px;font-weight:800;color:#EF4444;margin:0">
              أخبار واردة من المواطنين بانتظار موافقتك واعتمادها (${pendingNews.length})
            </h2>
          </div>
          
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:14px">
            ${pendingNews.map(item => `
              <div style="background:#0F273D;border:1.5px solid rgba(239,68,68,0.4);border-radius:16px;padding:16px;box-shadow:0 6px 20px rgba(0,0,0,0.25);display:flex;flex-direction:column;justify-content:space-between">
                <div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
                    <span class="badge" style="background:rgba(2,132,199,0.25);color:#38BDF8;font-weight:800;font-size:11.5px;padding:3px 8px;border-radius:6px">
                      📍 ${escHtml(item.city || 'المنزلة')} • ${escHtml(NEWS_CATEGORIES[item.category]?.label || 'عام')}
                    </span>
                    <span style="font-size:11.5px;color:rgba(255,255,255,0.5)">${formatDate(item.createdAt || Date.now())}</span>
                  </div>

                  <h3 style="font-size:15px;font-weight:800;color:#fff;margin:0 0 6px 0;line-height:1.4">${escHtml(item.title)}</h3>
                  <div style="font-size:12.5px;color:#F5A623;font-weight:700;margin-bottom:8px">📍 ${escHtml(item.location)}</div>
                  
                  ${item.details ? `<p style="font-size:12.5px;color:rgba(255,255,255,0.85);background:rgba(255,255,255,0.06);padding:10px;border-radius:8px;margin:0 0 12px 0;line-height:1.5">${escHtml(item.details)}</p>` : ''}
                  
                  <div style="font-size:11.5px;color:rgba(255,255,255,0.6);margin-bottom:14px">
                    بواسطة: <strong style="color:#fff">${escHtml(item.userName || 'مواطن')}</strong>
                  </div>
                </div>

                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="btn btn-sm btn-success btn-approve-news" data-nid="${escAttr(item.id)}" style="flex:1;border-radius:8px;font-weight:800;font-size:12px;padding:7px">
                    ✓ اعتماد ونشر
                  </button>
                  <button type="button" class="btn btn-sm btn-outline btn-edit-news" data-nid="${escAttr(item.id)}" style="border-radius:8px;font-weight:800;font-size:12px;padding:7px 12px;color:#38BDF8;border-color:#38BDF8">
                    ✏️ تعديل
                  </button>
                  <button type="button" class="btn btn-sm btn-danger btn-delete-news" data-nid="${escAttr(item.id)}" style="border-radius:8px;font-weight:800;font-size:12px;padding:7px 12px">
                    ✕ رفض
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- 2. Published News Table with Edit / Delete Controls -->
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px">
          <h2 style="font-size:16px;font-weight:800;color:#fff;margin:0">
            الأخبار والتحديثات المنشورة الحالية (${publishedNews.length})
          </h2>

          <input type="text" id="admin-search-live-news" class="form-input" placeholder="🔍 بحث في الأخبار المنشورة..." style="max-width:260px;font-size:12.5px;padding:6px 12px;margin:0" />
        </div>

        <div class="dashboard-table-wrapper" style="background:#0F273D;border-radius:16px;border:1px solid rgba(255,255,255,0.1);overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%">
          <table class="dashboard-table" style="width:100%;min-width:860px;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.7);font-size:12px">
                <th style="padding:12px">الخبر / الحدث</th>
                <th style="padding:12px">الموقع والمدينة</th>
                <th style="padding:12px">التصنيف</th>
                <th style="padding:12px">التفاعلات</th>
                <th style="padding:12px">التاريخ</th>
                <th style="text-align:center;padding:12px">إجراءات التحكم</th>
              </tr>
            </thead>
            <tbody id="admin-live-news-tbody">
              ${publishedNews.map(item => `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.05)" class="admin-news-table-row" data-search-text="${escAttr((item.title + ' ' + item.location + ' ' + (item.city || '')).toLowerCase())}">
                  <td style="padding:12px;color:#fff;font-weight:700;font-size:13.5px">${escHtml(item.title)}</td>
                  <td style="padding:12px;color:#38BDF8;font-size:12px">📍 ${escHtml(item.location)} (${escHtml(item.city || 'المنزلة')})</td>
                  <td style="padding:12px;font-size:12px;color:rgba(255,255,255,0.8)">${escHtml(NEWS_CATEGORIES[item.category]?.label || item.category || 'عام')}</td>
                  <td style="padding:12px;font-size:12px;color:#10B981;font-weight:700">
                    👍 ${item.reactions?.confirm || 0} • ❤️ ${item.reactions?.love || 0}
                  </td>
                  <td style="padding:12px;font-size:11.5px;color:rgba(255,255,255,0.6)">${formatDate(item.createdAt || Date.now())}</td>
                  <td style="text-align:center;padding:12px;white-space:nowrap">
                    <button class="btn btn-xs btn-outline btn-edit-news" data-nid="${escAttr(item.id)}" style="border-radius:6px;padding:4px 10px;margin-left:4px;color:#38BDF8;border-color:#38BDF8" title="تعديل">
                      ✏️ تعديل
                    </button>
                    <button class="btn btn-xs btn-danger btn-delete-news" data-nid="${escAttr(item.id)}" style="border-radius:6px;padding:4px 8px" title="حذف">
                      ${ICONS.trash}
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Search Filter Handler
  document.getElementById('admin-search-live-news')?.addEventListener('input', (e) => {
    const q = (e.target.value || '').trim().toLowerCase();
    $container.querySelectorAll('.admin-news-table-row').forEach(row => {
      const text = row.getAttribute('data-search-text') || '';
      row.style.display = text.includes(q) ? '' : 'none';
    });
  });

  // Approve Listener
  $container.querySelectorAll('.btn-approve-news').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nid = btn.getAttribute('data-nid');
      try {
        await adminApproveLiveNews(nid);
        toast.success('تم اعتماد ونشر الخبر وإرسال إشعار فوري للجميع! 🔥');
        renderAdminLiveNews($container);
      } catch (err) {
        toast.error(err.message || 'فشلت العملية');
      }
    });
  });

  // Edit Listener
  $container.querySelectorAll('.btn-edit-news').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nid = btn.getAttribute('data-nid');
      const allNews = [...pendingNews, ...publishedNews];
      const item = allNews.find(n => n.id === nid);
      if (item) {
        openEditLiveNewsModal(item, () => renderAdminLiveNews($container));
      }
    });
  });

  // Delete Listener
  $container.querySelectorAll('.btn-delete-news').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nid = btn.getAttribute('data-nid');
      const ok = await showConfirm({
        title: 'حذف الخبر',
        message: 'هل أنت متأكد من حذف هذا التحديث نهائياً من يحدث الآن؟',
        confirmText: 'نعم، حذف نهائي',
        cancelText: 'إلغاء'
      });
      if (ok) {
        try {
          await adminDeleteLiveNews(nid);
          toast.success('تم حذف التحديث بنجاح');
          renderAdminLiveNews($container);
        } catch (err) {
          toast.error(err.message || 'فشل الحذف');
        }
      }
    });
  });

  // Post Admin News Directly
  document.getElementById('btn-admin-post-live-news')?.addEventListener('click', () => {
    const user = getCurrentUser();
    const modal = showModal({
      title: '📢 نشر خبر / تنبيه رسمي عاجل',
      size: 'md',
      content: `
        <form id="form-admin-direct-news" style="display:flex;flex-direction:column;gap:12px" onsubmit="return false">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">عنوان الخبر / التنبيه <span class="required">*</span></label>
            <input type="text" id="admin-news-title" class="form-input" placeholder="مثال: تنبيه بخصوص انقطاع المياه غداً / افتتاح معرض..." required />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="form-group" style="margin:0">
              <label class="form-label" style="font-weight:700">المدينة <span class="required">*</span></label>
              <select id="admin-news-city" class="form-select">
                <option value="المنزلة">📍 المنزلة</option>
                <option value="المطرية">🌊 المطرية</option>
                <option value="العصافرة">🌾 العصافرة والقرى المجاورة</option>
                <option value="المنزلة والمطرية">🏙️ المنزلة والمطرية معاً</option>
              </select>
            </div>
            <div class="form-group" style="margin:0">
              <label class="form-label" style="font-weight:700">التصنيف <span class="required">*</span></label>
              <select id="admin-news-cat" class="form-select">
                ${Object.entries(NEWS_CATEGORIES).map(([k, c]) => `
                  <option value="${k}">${c.icon} ${c.label}</option>
                `).join('')}
              </select>
            </div>
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">المكان / المنطقة بالتحديد <span class="required">*</span></label>
            <input type="text" id="admin-news-location" class="form-input" placeholder="مثال: شارع عبد المنعم رياض، المنزلة" required />
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">تفاصيل الخبر / التنبيه</label>
            <textarea id="admin-news-details" class="form-textarea" rows="3" placeholder="تفاصيل وبيان الخبر..."></textarea>
          </div>
        </form>
      `,
      buttons: [
        {
          label: '🚀 نشر وإرسال إشعار فوري للجميع',
          type: 'primary',
          closeOnClick: false,
          onClick: async () => {
            const title = document.getElementById('admin-news-title')?.value.trim();
            const location = document.getElementById('admin-news-location')?.value.trim();
            const city = document.getElementById('admin-news-city')?.value;
            const category = document.getElementById('admin-news-cat')?.value;
            const details = document.getElementById('admin-news-details')?.value.trim();

            if (!title || !location) {
              toast.warning('يرجى ملء العنوان والمكان');
              return;
            }

            try {
              await submitLiveReport({
                title,
                location,
                city,
                category,
                statusTagKey: 'urgent_tag',
                details,
                user,
                isAdminUser: true
              });
              toast.success('تم نشر التنبيه الرسمي وإرسال إشعار فوري للجميع! 📢');
              modal.close();
              renderAdminLiveNews($container);
            } catch (err) {
              toast.error(err.message || 'فشل النشر');
            }
          }
        },
        { label: 'إلغاء', type: 'ghost', closeOnClick: true }
      ]
    });
  });
}

/**
 * Modal to Edit an Existing Live News Report
 */
function openEditLiveNewsModal(item, onSaveCallback) {
  const modal = showModal({
    title: '✏️ تعديل خبر في (المنزلة والمطرية الآن)',
    size: 'md',
    content: `
      <form id="form-edit-live-news" style="display:flex;flex-direction:column;gap:12px" onsubmit="return false">
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-weight:700">عنوان الخبر <span class="required">*</span></label>
          <input type="text" id="edit-news-title" class="form-input" value="${escAttr(item.title || '')}" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">المدينة <span class="required">*</span></label>
            <select id="edit-news-city" class="form-select">
              <option value="المنزلة" ${item.city === 'المنزلة' ? 'selected' : ''}>📍 المنزلة</option>
              <option value="المطرية" ${item.city === 'المطرية' ? 'selected' : ''}>🌊 المطرية</option>
              <option value="العصافرة" ${item.city === 'العصافرة' ? 'selected' : ''}>🌾 العصافرة والقرى المجاورة</option>
              <option value="المنزلة والمطرية" ${item.city === 'المنزلة والمطرية' ? 'selected' : ''}>🏙️ المنزلة والمطرية معاً</option>
            </select>
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">التصنيف <span class="required">*</span></label>
            <select id="edit-news-cat" class="form-select">
              ${Object.entries(NEWS_CATEGORIES).map(([k, c]) => `
                <option value="${k}" ${item.category === k ? 'selected' : ''}>${c.icon} ${c.label}</option>
              `).join('')}
            </select>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">المكان / الشارع بالتحديد <span class="required">*</span></label>
            <input type="text" id="edit-news-location" class="form-input" value="${escAttr(item.location || '')}" required />
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-weight:700">شارة الحالة</label>
            <select id="edit-news-tag" class="form-select">
              ${Object.entries(STATUS_TAGS).map(([k, t]) => `
                <option value="${k}" ${item.statusTagKey === k ? 'selected' : ''}>${t.label}</option>
              `).join('')}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-weight:700">تفاصيل الخبر</label>
          <textarea id="edit-news-details" class="form-textarea" rows="3">${escHtml(item.details || '')}</textarea>
        </div>
      </form>
    `,
    buttons: [
      {
        label: '💾 حفظ التعديلات ونشرها',
        type: 'primary',
        closeOnClick: false,
        onClick: async () => {
          const title = document.getElementById('edit-news-title')?.value.trim();
          const location = document.getElementById('edit-news-location')?.value.trim();
          const city = document.getElementById('edit-news-city')?.value;
          const category = document.getElementById('edit-news-cat')?.value;
          const statusTagKey = document.getElementById('edit-news-tag')?.value;
          const details = document.getElementById('edit-news-details')?.value.trim();

          if (!title || !location) {
            toast.warning('يرجى ملء العنوان والمكان');
            return;
          }

          try {
            await adminUpdateLiveNews(item.id, {
              title,
              location,
              city,
              category,
              statusTagKey,
              details,
              status: 'published'
            });

            toast.success('تم حفظ تعديلات الخبر بنجاح! 💾');
            modal.close();
            if (onSaveCallback) onSaveCallback();
          } catch (err) {
            toast.error(err.message || 'فشل حفظ التعديل');
          }
        }
      },
      { label: 'إلغاء', type: 'ghost', closeOnClick: true }
    ]
  });
}

// ─────────────────────────────────────────────
//  DATABASE INTEGRITY & TURSO HEALTH SECTION
// ─────────────────────────────────────────────
async function renderAdminIntegrity($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  const startTime = performance.now();
  let healthResult = null;
  let latencyMs = 0;
  try {
    const res = await fetch(`${WORKER_URL}/api/health`, { cache: 'no-store' });
    healthResult = await res.json();
    latencyMs = Math.round(performance.now() - startTime);
  } catch (e) {
    healthResult = { success: false, error: e.message };
    latencyMs = Math.round(performance.now() - startTime);
  }

  const [places, users, categories, products, offers] = await Promise.all([
    loadAdminPlacesMap().catch(() => ({})),
    getAllUsersTurso().catch(() => ({})),
    getCategories().catch(() => []),
    getAllProducts().catch(() => []),
    dbGet('offers').catch(() => ({}))
  ]);

  const placesCount = Object.keys(places || {}).length;
  const usersCount = Object.keys(users || {}).length;
  const categoriesCount = (categories || []).length;
  const productsCount = (products || []).length;
  const offersCount = Object.keys(offers || {}).length;
  const isHealthy = healthResult?.success === true;

  $container.innerHTML = `
    <div class="admin-fade-in">
      <div class="dashboard-header" style="margin-bottom:24px">
        <div>
          <h1 class="dashboard-header__title" style="color:#FFFFFF;font-weight:900;display:flex;align-items:center;gap:10px">
            <span>🛡️</span>
            <span>سلامة وتناسق قاعدة بيانات Turso</span>
          </h1>
          <div class="dashboard-header__subtitle" style="color:#CBD5E1;font-size:13.5px">
            فحص حي مباشر لصحة خوادم Turso DB وسرعة الاستجابة وسلامة الجداول والربط السحابي
          </div>
        </div>
      </div>

      <!-- Health Status Banner -->
      <div style="background:${isHealthy ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'};border:1.5px solid ${isHealthy ? '#10B981' : '#EF4444'};border-radius:16px;padding:20px;margin-bottom:24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px">
        <div style="display:flex;align-items:center;gap:14px">
          <div style="font-size:36px">${isHealthy ? '✅' : '⚠️'}</div>
          <div>
            <div style="font-size:17px;font-weight:800;color:${isHealthy ? '#10B981' : '#EF4444'}">
              ${isHealthy ? 'قاعدة بيانات Turso السحابية متصلة وتعمل بكفاءة 100%' : 'تنبيه: تعذر الاتصال المباشر بقاعدة بيانات Turso'}
            </div>
            <div style="font-size:12.5px;color:#CBD5E1;margin-top:4px">
              وقت الاستجابة (Latency): <strong style="color:#F5A623">${latencyMs}ms</strong> | المحرك السحابي: <strong>Cloudflare Worker + Turso (libSQL)</strong>
            </div>
          </div>
        </div>
        <button type="button" id="btn-recheck-integrity" class="btn" style="background:#1B4F72;color:#fff;font-weight:800;border-radius:10px;padding:10px 18px;cursor:pointer">
          🔄 إعادة الفحص الآن
        </button>
      </div>

      <!-- Database Tables Count Grid -->
      <div class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;margin-bottom:28px">
        <div class="stat-card" style="background:#0F2B48;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px">
          <div style="font-size:13px;color:#94A3B8;font-weight:700">جدول الأماكن (Places)</div>
          <div style="font-size:1.8rem;font-weight:900;color:#38BDF8;margin-top:6px">${placesCount} سجل</div>
          <div style="font-size:11.5px;color:#10B981;margin-top:4px">متزامن مع Turso</div>
        </div>
        <div class="stat-card" style="background:#0F2B48;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px">
          <div style="font-size:13px;color:#94A3B8;font-weight:700">جدول المستخدمين (Users)</div>
          <div style="font-size:1.8rem;font-weight:900;color:#8B5CF6;margin-top:6px">${usersCount} مستخدم</div>
          <div style="font-size:11.5px;color:#10B981;margin-top:4px">متزامن مع Turso</div>
        </div>
        <div class="stat-card" style="background:#0F2B48;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px">
          <div style="font-size:13px;color:#94A3B8;font-weight:700">جدول التصنيفات (Categories)</div>
          <div style="font-size:1.8rem;font-weight:900;color:#F5A623;margin-top:6px">${categoriesCount} تصنيف</div>
          <div style="font-size:11.5px;color:#10B981;margin-top:4px">متزامن مع Turso</div>
        </div>
        <div class="stat-card" style="background:#0F2B48;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px">
          <div style="font-size:13px;color:#94A3B8;font-weight:700">جدول المنتجات (Products)</div>
          <div style="font-size:1.8rem;font-weight:900;color:#EC4899;margin-top:6px">${productsCount} منتج</div>
          <div style="font-size:11.5px;color:#10B981;margin-top:4px">متزامن مع Turso</div>
        </div>
        <div class="stat-card" style="background:#0F2B48;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px">
          <div style="font-size:13px;color:#94A3B8;font-weight:700">جدول العروض (Offers)</div>
          <div style="font-size:1.8rem;font-weight:900;color:#10B981;margin-top:6px">${offersCount} عرض</div>
          <div style="font-size:11.5px;color:#10B981;margin-top:4px">متزامن مع Turso</div>
        </div>
      </div>

      <!-- Cache & Sync Tools -->
      <div style="background:#0F2B48;border-radius:16px;padding:22px;border:1px solid rgba(255,255,255,0.1)">
        <h2 style="font-size:16px;font-weight:800;color:#FFFFFF;margin:0 0 12px 0">
          🛠️ أدوات صيانة البيانات والكاش
        </h2>
        <p style="font-size:13px;color:#CBD5E1;margin-bottom:16px">
          تتيح هذه الأدوات تفريغ الكاش المحلي في المتصفح وإعادة جلب كافة البيانات من Turso مباشرة بدون الحاجة لإعادة تحميل الصفحة.
        </p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button type="button" id="btn-purge-admin-cache" class="btn" style="background:#0284C7;color:#fff;font-weight:800;border-radius:10px;padding:10px 18px;cursor:pointer">
            🧹 تفريغ الكاش وإعادة المزامنة الفورية مع Turso
          </button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-recheck-integrity')?.addEventListener('click', () => {
    renderAdminIntegrity($container);
  });

  document.getElementById('btn-purge-admin-cache')?.addEventListener('click', async () => {
    adminCache.places = null;
    adminCache.users = null;
    adminCache.products = null;
    adminCache.offers = null;
    adminCache.categories = null;
    adminCache.reviews = null;
    adminCache.settings = null;
    adminCache.isPreloaded = false;
    toast.info('جاري إعادة جلب وتحديث البيانات من Turso...');
    await preloadAdminData();
    toast.success('تم تفريغ الكاش وتحديث كافة الجداول مع Turso بنجاح! ✨');
    renderAdminIntegrity($container);
  });
}

// ─────────────────────────────────────────────
//  SECTION: JOB SEEKERS (الباحثون عن عمل)
// ─────────────────────────────────────────────
async function renderAdminJobSeekers($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  try {
    const token = await getIdToken();
    const res = await api.get('/api/job-seekers?status=all', token);
    const seekers = res.data || [];

    let statusFilter = 'all';
    let searchQuery = '';

    function renderUI() {
      const activeCount = seekers.filter(s => s.status === 'active').length;
      const employedCount = seekers.filter(s => s.status === 'employed').length;
      const deletedCount = seekers.filter(s => s.status === 'deleted').length;

      const filtered = seekers.filter(s => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (searchQuery) {
          const q = normalizeArabic(searchQuery.toLowerCase());
          const hay = normalizeArabic(`${s.name} ${s.profession} ${s.location || ''} ${s.phone || ''} ${s.bio || ''}`.toLowerCase());
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      $container.innerHTML = `
        <div class="admin-fade-in">
          <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:22px">
            <div>
              <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:900;display:flex;align-items:center;gap:10px">
                <span style="color:#F5A623">💼</span>
                <span>إدارة الباحثين عن عمل والكوادر المحلية</span>
              </h1>
              <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
                مراجعة بيانات الباحثين عن عمل، التواصل عبر أرقام هواتفهم الكاملة، وتغيير الحالات أو الحذف
              </div>
            </div>
            <a href="/job-seekers.html" target="_blank" class="btn" style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.25);border-radius:12px;font-weight:800;font-size:13px;text-decoration:none">
              🌐 عرض الصفحة العامة
            </a>
          </div>

          <!-- Quick Stats Grid -->
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:14px;margin-bottom:22px">
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(255,255,255,0.1)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">إجمالي الباحثين عن عمل</div>
              <div style="font-size:1.8rem;font-weight:900;color:#38BDF8;margin-top:4px">${seekers.length}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(16,185,129,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">يبحثون عن عمل حالياً</div>
              <div style="font-size:1.8rem;font-weight:900;color:#10B981;margin-top:4px">${activeCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(245,166,35,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">تم التوظيف بنجاح</div>
              <div style="font-size:1.8rem;font-weight:900;color:#F5A623;margin-top:4px">${employedCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(239,68,68,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">سجلات محذوفة</div>
              <div style="font-size:1.8rem;font-weight:900;color:#EF4444;margin-top:4px">${deletedCount}</div>
            </div>
          </div>

          <!-- Controls Bar -->
          <div style="background:#0F273D;border-radius:16px;padding:16px;border:1px solid rgba(255,255,255,0.1);display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:20px">
            <div style="display:flex;gap:10px;flex:1;min-width:260px">
              <input type="text" id="admin-seeker-search" placeholder="ابحث بالاسم، المهنة، الهاتف، أو المكان..." value="${escHtml(searchQuery)}" class="form-input" style="background:#091926;border-color:rgba(255,255,255,0.15);color:#fff" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-filter-seeker-status ${statusFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-status="all">الكل (${seekers.length})</button>
              <button type="button" class="btn btn-sm btn-filter-seeker-status ${statusFilter === 'active' ? 'btn-primary' : 'btn-outline'}" data-status="active">متاح (${activeCount})</button>
              <button type="button" class="btn btn-sm btn-filter-seeker-status ${statusFilter === 'employed' ? 'btn-primary' : 'btn-outline'}" data-status="employed">تم التوظيف (${employedCount})</button>
              <button type="button" class="btn btn-sm btn-filter-seeker-status ${statusFilter === 'deleted' ? 'btn-primary' : 'btn-outline'}" data-status="deleted">محذوف (${deletedCount})</button>
            </div>
          </div>

          <!-- Table -->
          <div class="table-responsive" style="background:#0F273D;border-radius:16px;border:1px solid rgba(255,255,255,0.1);overflow:hidden">
            <table class="table" style="color:#fff;margin:0;width:100%;font-size:13.5px">
              <thead>
                <tr style="background:rgba(255,255,255,0.06);border-bottom:1px solid rgba(255,255,255,0.1);color:#94A3B8;text-align:right">
                  <th style="padding:12px 14px">#</th>
                  <th style="padding:12px 14px">الاسم والمهنة</th>
                  <th style="padding:12px 14px">النوع / العمر</th>
                  <th style="padding:12px 14px">المكان / الخبرة</th>
                  <th style="padding:12px 14px">رقم الهاتف (غير مشفر)</th>
                  <th style="padding:12px 14px">الحالة</th>
                  <th style="padding:12px 14px">تاريخ الإضافة</th>
                  <th style="padding:12px 14px;text-align:center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length === 0 ? `
                  <tr><td colspan="8" style="text-align:center;padding:3rem;color:rgba(255,255,255,0.5)">لا توجد سجلات مطابقة</td></tr>
                ` : filtered.map((s, idx) => `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.06);background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'}">
                    <td style="padding:12px 14px;color:rgba(255,255,255,0.5);font-size:12px">${s.id}</td>
                    <td style="padding:12px 14px">
                      <div style="font-weight:800;color:#fff">${escHtml(s.name)}</div>
                      <span class="badge" style="font-size:11px;background:rgba(2,132,199,0.2);color:#38BDF8;border:1px solid rgba(2,132,199,0.3);margin-top:2px">💼 ${escHtml(s.profession)}</span>
                    </td>
                    <td style="padding:12px 14px">
                      <div>${s.gender === 'female' ? 'أنثى' : 'ذكر'}</div>
                      <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">${s.age ? `${s.age} سنة` : 'غير محدد'}</div>
                    </td>
                    <td style="padding:12px 14px">
                      <div>📍 ${escHtml(s.location || 'المنزلة')}</div>
                      <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">${s.experience_years ? `خبرة ${s.experience_years} سنوات` : 'مبتدئ'}</div>
                    </td>
                    <td style="padding:12px 14px">
                      <div style="font-family:monospace;font-size:13.5px;font-weight:700;color:#FCD34D;direction:ltr;text-align:right">
                        ${escHtml(s.phone || '—')}
                      </div>
                      <div style="display:flex;gap:6px;margin-top:4px">
                        ${s.phone ? `
                          <a href="https://wa.me/2${s.phone}" target="_blank" class="btn btn-xs" style="background:#25D366;color:#fff;border-radius:6px;font-size:11px;padding:2px 8px;text-decoration:none">واتساب</a>
                          <a href="tel:${s.phone}" class="btn btn-xs" style="background:#0284C7;color:#fff;border-radius:6px;font-size:11px;padding:2px 8px;text-decoration:none">اتصال</a>
                        ` : ''}
                      </div>
                    </td>
                    <td style="padding:12px 14px">
                      <span class="badge" style="font-size:11px;${s.status === 'active' ? 'background:rgba(16,185,129,0.2);color:#10B981;border:1px solid rgba(16,185,129,0.4)' : s.status === 'employed' ? 'background:rgba(245,166,35,0.2);color:#F5A623;border:1px solid rgba(245,166,35,0.4)' : 'background:rgba(239,68,68,0.2);color:#EF4444;border:1px solid rgba(239,68,68,0.4)'}">
                        ${s.status === 'active' ? '⚡ متاح للعمل' : s.status === 'employed' ? '🎉 تم التوظيف' : '🗑️ محذوف'}
                      </span>
                    </td>
                    <td style="padding:12px 14px;color:rgba(255,255,255,0.6);font-size:12px">
                      ${formatDate(s.created_at || Date.now())}
                    </td>
                    <td style="padding:12px 14px;text-align:center">
                      <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
                        ${s.status !== 'active' ? `
                          <button type="button" class="btn btn-xs btn-outline btn-set-seeker-status" data-id="${s.id}" data-status="active" style="border-color:#10B981;color:#10B981">تفعيل</button>
                        ` : `
                          <button type="button" class="btn btn-xs btn-outline btn-set-seeker-status" data-id="${s.id}" data-status="employed" style="border-color:#F5A623;color:#F5A623">توظيف 🎉</button>
                        `}
                        ${s.status !== 'deleted' ? `
                          <button type="button" class="btn btn-xs btn-outline btn-delete-seeker-admin" data-id="${s.id}" style="border-color:#EF4444;color:#EF4444">حذف</button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      // Event handlers
      const $searchInput = document.getElementById('admin-seeker-search');
      $searchInput?.addEventListener('input', () => {
        searchQuery = $searchInput.value.trim();
        renderUI();
      });

      $container.querySelectorAll('.btn-filter-seeker-status').forEach(btn => {
        btn.addEventListener('click', () => {
          statusFilter = btn.getAttribute('data-status');
          renderUI();
        });
      });

      $container.querySelectorAll('.btn-set-seeker-status').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const targetStatus = btn.getAttribute('data-status');
          try {
            const tok = await getIdToken();
            await api.post(`/api/job-seekers/${id}/status`, { status: targetStatus }, tok);
            toast.success('تم تحديث حالة الباحث عن عمل بنجاح');
            const item = seekers.find(x => String(x.id) === String(id));
            if (item) item.status = targetStatus;
            renderUI();
          } catch (err) {
            toast.error(err.message || 'فشل تحديث الحالة');
          }
        });
      });

      $container.querySelectorAll('.btn-delete-seeker-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          if (!confirm('هل أنت متأكد من حذف هذه السيرة الذاتية؟')) return;
          try {
            const tok = await getIdToken();
            await api.delete(`/api/job-seekers/${id}`, tok);
            toast.success('تم حذف السيرة الذاتية');
            const item = seekers.find(x => String(x.id) === String(id));
            if (item) item.status = 'deleted';
            renderUI();
          } catch (err) {
            toast.error(err.message || 'فشل الحذف');
          }
        });
      });
    }

    renderUI();
  } catch (err) {
    console.error('[Admin Job Seekers Error]:', err);
    $container.innerHTML = `
      <div class="empty-state" style="margin-top:40px">
        <span class="empty-state__icon">⚠️</span>
        <h3>تعذر تحميل بيانات الباحثين عن عمل</h3>
        <p style="color:var(--danger)">${escHtml(err.message || 'خطأ في الاتصال')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()">إعادة المحاولة</button>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────
//  SECTION: JOBS (الوظائف الشاغرة)
// ─────────────────────────────────────────────
async function renderAdminJobs($container) {
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  try {
    const token = await getIdToken();
    const res = await api.get('/api/jobs?status=all', token);
    const jobs = res.data || [];

    let statusFilter = 'all';
    let searchQuery = '';

    function renderUI() {
      const activeCount = jobs.filter(j => j.status === 'active').length;
      const filledCount = jobs.filter(j => j.status === 'filled').length;
      const deletedCount = jobs.filter(j => j.status === 'deleted').length;

      const filtered = jobs.filter(j => {
        if (statusFilter !== 'all' && j.status !== statusFilter) return false;
        if (searchQuery) {
          const q = normalizeArabic(searchQuery.toLowerCase());
          const hay = normalizeArabic(`${j.title} ${j.workplace} ${j.profession} ${j.location || ''} ${j.phone || ''} ${j.description || ''}`.toLowerCase());
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      $container.innerHTML = `
        <div class="admin-fade-in">
          <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:22px">
            <div>
              <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:900;display:flex;align-items:center;gap:10px">
                <span style="color:#F5A623">📢</span>
                <span>إدارة الوظائف الشاغرة وفرص العمل</span>
              </h1>
              <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
                مراجعة إعلانات الوظائف المنشورة في المنزلة والمطرية، التحكم بحالاتها وحذف المخالف منها
              </div>
            </div>
            <a href="/jobs.html" target="_blank" class="btn" style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.25);border-radius:12px;font-weight:800;font-size:13px;text-decoration:none">
              🌐 عرض لوحة الوظائف العامة
            </a>
          </div>

          <!-- Quick Stats Grid -->
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:14px;margin-bottom:22px">
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(255,255,255,0.1)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">إجمالي إعلانات الوظائف</div>
              <div style="font-size:1.8rem;font-weight:900;color:#38BDF8;margin-top:4px">${jobs.length}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(16,185,129,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">متاحة للتقديم الآن</div>
              <div style="font-size:1.8rem;font-weight:900;color:#10B981;margin-top:4px">${activeCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(245,166,35,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">تم شغل الوظيفة</div>
              <div style="font-size:1.8rem;font-weight:900;color:#F5A623;margin-top:4px">${filledCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(239,68,68,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">وظائف محذوفة</div>
              <div style="font-size:1.8rem;font-weight:900;color:#EF4444;margin-top:4px">${deletedCount}</div>
            </div>
          </div>

          <!-- Controls Bar -->
          <div style="background:#0F273D;border-radius:16px;padding:16px;border:1px solid rgba(255,255,255,0.1);display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:20px">
            <div style="display:flex;gap:10px;flex:1;min-width:260px">
              <input type="text" id="admin-job-search" placeholder="ابحث بعنوان الوظيفة، مكان العمل، الهاتف..." value="${escHtml(searchQuery)}" class="form-input" style="background:#091926;border-color:rgba(255,255,255,0.15);color:#fff" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-filter-job-status ${statusFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-status="all">الكل (${jobs.length})</button>
              <button type="button" class="btn btn-sm btn-filter-job-status ${statusFilter === 'active' ? 'btn-primary' : 'btn-outline'}" data-status="active">متاحة (${activeCount})</button>
              <button type="button" class="btn btn-sm btn-filter-job-status ${statusFilter === 'filled' ? 'btn-primary' : 'btn-outline'}" data-status="filled">تم شغلها (${filledCount})</button>
              <button type="button" class="btn btn-sm btn-filter-job-status ${statusFilter === 'deleted' ? 'btn-primary' : 'btn-outline'}" data-status="deleted">محذوفة (${deletedCount})</button>
            </div>
          </div>

          <!-- Table -->
          <div class="table-responsive" style="background:#0F273D;border-radius:16px;border:1px solid rgba(255,255,255,0.1);overflow:hidden">
            <table class="table" style="color:#fff;margin:0;width:100%;font-size:13.5px">
              <thead>
                <tr style="background:rgba(255,255,255,0.06);border-bottom:1px solid rgba(255,255,255,0.1);color:#94A3B8;text-align:right">
                  <th style="padding:12px 14px">#</th>
                  <th style="padding:12px 14px">عنوان الوظيفة وجهة العمل</th>
                  <th style="padding:12px 14px">النشاط / المكان</th>
                  <th style="padding:12px 14px">الراتب ومواعيد العمل</th>
                  <th style="padding:12px 14px">رقم التواصل (معلن)</th>
                  <th style="padding:12px 14px">الحالة</th>
                  <th style="padding:12px 14px">تاريخ النشر</th>
                  <th style="padding:12px 14px;text-align:center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length === 0 ? `
                  <tr><td colspan="8" style="text-align:center;padding:3rem;color:rgba(255,255,255,0.5)">لا توجد سجلات مطابقة</td></tr>
                ` : filtered.map((j, idx) => `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.06);background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'}">
                    <td style="padding:12px 14px;color:rgba(255,255,255,0.5);font-size:12px">${j.id}</td>
                    <td style="padding:12px 14px">
                      <div style="font-weight:800;color:#fff">${escHtml(j.title)}</div>
                      <div style="font-size:12px;color:#FCD34D;margin-top:2px">🏢 ${escHtml(j.workplace)}</div>
                    </td>
                    <td style="padding:12px 14px">
                      <span class="badge" style="font-size:11px;background:rgba(2,132,199,0.2);color:#38BDF8;border:1px solid rgba(2,132,199,0.3)">💼 ${escHtml(j.profession)}</span>
                      <div style="font-size:11.5px;color:rgba(255,255,255,0.6);margin-top:2px">📍 ${escHtml(j.location || 'المنزلة')}</div>
                    </td>
                    <td style="padding:12px 14px">
                      <div style="font-weight:700;color:#10B981">${j.salary_type === 'specified' && j.salary ? `${Number(j.salary).toLocaleString('ar-EG')} ج.م` : 'يحدد في المقابلة'}</div>
                      <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">⏰ ${escHtml(j.working_hours || 'غير محدد')}</div>
                    </td>
                    <td style="padding:12px 14px">
                      <div style="font-family:monospace;font-size:13.5px;font-weight:700;color:#FCD34D;direction:ltr;text-align:right">
                        ${escHtml(j.phone || '—')}
                      </div>
                      <div style="display:flex;gap:6px;margin-top:4px">
                        ${j.phone ? `
                          <a href="https://wa.me/2${j.phone}" target="_blank" class="btn btn-xs" style="background:#25D366;color:#fff;border-radius:6px;font-size:11px;padding:2px 8px;text-decoration:none">واتساب</a>
                          <a href="tel:${j.phone}" class="btn btn-xs" style="background:#0284C7;color:#fff;border-radius:6px;font-size:11px;padding:2px 8px;text-decoration:none">اتصال</a>
                        ` : ''}
                      </div>
                    </td>
                    <td style="padding:12px 14px">
                      <span class="badge" style="font-size:11px;${j.status === 'active' ? 'background:rgba(16,185,129,0.2);color:#10B981;border:1px solid rgba(16,185,129,0.4)' : j.status === 'filled' ? 'background:rgba(245,166,35,0.2);color:#F5A623;border:1px solid rgba(245,166,35,0.4)' : 'background:rgba(239,68,68,0.2);color:#EF4444;border:1px solid rgba(239,68,68,0.4)'}">
                        ${j.status === 'active' ? '⚡ متاحة للتقديم' : j.status === 'filled' ? '🎉 تم شغلها' : '🗑️ محذوفة'}
                      </span>
                    </td>
                    <td style="padding:12px 14px;color:rgba(255,255,255,0.6);font-size:12px">
                      ${formatDate(j.created_at || Date.now())}
                    </td>
                    <td style="padding:12px 14px;text-align:center">
                      <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
                        ${j.status !== 'active' ? `
                          <button type="button" class="btn btn-xs btn-outline btn-set-job-status" data-id="${j.id}" data-status="active" style="border-color:#10B981;color:#10B981">تفعيل</button>
                        ` : `
                          <button type="button" class="btn btn-xs btn-outline btn-set-job-status" data-id="${j.id}" data-status="filled" style="border-color:#F5A623;color:#F5A623">تم شغلها 🎉</button>
                        `}
                        ${j.status !== 'deleted' ? `
                          <button type="button" class="btn btn-xs btn-outline btn-delete-job-admin" data-id="${j.id}" style="border-color:#EF4444;color:#EF4444">حذف</button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      // Event handlers
      const $searchInput = document.getElementById('admin-job-search');
      $searchInput?.addEventListener('input', () => {
        searchQuery = $searchInput.value.trim();
        renderUI();
      });

      $container.querySelectorAll('.btn-filter-job-status').forEach(btn => {
        btn.addEventListener('click', () => {
          statusFilter = btn.getAttribute('data-status');
          renderUI();
        });
      });

      $container.querySelectorAll('.btn-set-job-status').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const targetStatus = btn.getAttribute('data-status');
          try {
            const tok = await getIdToken();
            await api.post(`/api/jobs/${id}/status`, { status: targetStatus }, tok);
            toast.success('تم تحديث حالة الوظيفة بنجاح');
            const item = jobs.find(x => String(x.id) === String(id));
            if (item) item.status = targetStatus;
            renderUI();
          } catch (err) {
            toast.error(err.message || 'فشل تحديث الحالة');
          }
        });
      });

      $container.querySelectorAll('.btn-delete-job-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          if (!confirm('هل أنت متأكد من حذف هذا الإعلان الوظيفي؟')) return;
          try {
            const tok = await getIdToken();
            await api.delete(`/api/jobs/${id}`, tok);
            toast.success('تم حذف الوظيفة');
            const item = jobs.find(x => String(x.id) === String(id));
            if (item) item.status = 'deleted';
            renderUI();
          } catch (err) {
            toast.error(err.message || 'فشل الحذف');
          }
        });
      });
    }

    renderUI();
  } catch (err) {
    console.error('[Admin Jobs Error]:', err);
    $container.innerHTML = `
      <div class="empty-state" style="margin-top:40px">
        <span class="empty-state__icon">⚠️</span>
        <h3>تعذر تحميل بيانات الوظائف الشاغرة</h3>
        <p style="color:var(--danger)">${escHtml(err.message || 'خطأ في الاتصال')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()">إعادة المحاولة</button>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────
//  SECTION: COIN PURCHASES (طلبات شراء ذهبيات الدليل)
// ─────────────────────────────────────────────
let _adminCoinPurchasesFilter = 'pending';
let _adminCoinPurchasesSearch = '';

async function renderAdminCoinPurchases($container, filter = _adminCoinPurchasesFilter) {
  _adminCoinPurchasesFilter = filter;
  $container.innerHTML = '<div class="spinner spinner-lg" style="margin:4rem auto"></div>';

  try {
    const token = await getIdToken();
    const [purchasesRes, usersMap] = await Promise.all([
      api.get('/api/coins/purchases', token).catch(err => {
        console.warn('[Admin Coins] Purchases fetch failed:', err);
        return { success: false, data: [] };
      }),
      getAllUsersTurso().catch(err => {
        console.warn('[Admin Coins] Users fetch failed:', err);
        return {};
      })
    ]);

    const purchases = (purchasesRes && purchasesRes.data && Array.isArray(purchasesRes.data)) ? purchasesRes.data : [];
    const usersList = Object.values(usersMap || {}).map(u => ({
      ...u,
      points: Number(u.points || 0),
      totalEarned: Number(u.totalEarned || 0)
    })).sort((a, b) => (b.points || 0) - (a.points || 0));

    function renderUI() {
      const totalCount = purchases.length;
      const pendingCount = purchases.filter(p => p.status === 'pending').length;
      const approvedCount = purchases.filter(p => p.status === 'approved').length;
      const rejectedCount = purchases.filter(p => p.status === 'rejected').length;

      const totalEgp = purchases
        .filter(p => p.status === 'approved')
        .reduce((sum, p) => sum + (Number(p.amount_egp) || 0), 0);

      const totalCoinsIssued = purchases
        .filter(p => p.status === 'approved')
        .reduce((sum, p) => sum + (Number(p.coins || p.package_coins) || 0), 0);

      const totalCirculatingCoins = usersList.reduce((sum, u) => sum + (Number(u.points) || 0), 0);
      const usersWithCoinsCount = usersList.filter(u => (Number(u.points) || 0) > 0).length;

      // Filter logic
      let filteredPurchases = [];
      let filteredUsers = [];

      if (_adminCoinPurchasesFilter === 'balances') {
        filteredUsers = usersList.filter(u => {
          if (_adminCoinPurchasesSearch) {
            const q = normalizeArabic(_adminCoinPurchasesSearch.toLowerCase().trim());
            const hay = normalizeArabic(`${u.displayName || u.name || ''} ${u.email || ''} ${u.phone || ''} ${u.id || ''}`.toLowerCase());
            if (!hay.includes(q)) return false;
          }
          return true;
        });
      } else {
        filteredPurchases = purchases.filter(p => {
          if (_adminCoinPurchasesFilter !== 'all' && p.status !== _adminCoinPurchasesFilter) return false;
          if (_adminCoinPurchasesSearch) {
            const q = normalizeArabic(_adminCoinPurchasesSearch.toLowerCase().trim());
            const hay = normalizeArabic(`${p.user_name || ''} ${p.user_email || ''} ${p.user_phone || ''} ${p.sender_phone || p.vodafone_sender_number || ''} ${p.package_id || ''}`.toLowerCase());
            if (!hay.includes(q)) return false;
          }
          return true;
        });
      }

      $container.innerHTML = `
        <div class="admin-fade-in" id="admin-sec-coin-purchases">
          <div class="dashboard-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:22px">
            <div>
              <h1 class="dashboard-header__title" style="color:#fff;font-size:1.6rem;font-weight:900;display:flex;align-items:center;gap:10px">
                <span style="color:#F5A623">🪙</span>
                <span>نظام وإدارة ذهبيات الدليل (${totalCount} طلب / ${usersList.length} مستخدم)</span>
              </h1>
              <div class="dashboard-header__subtitle" style="color:rgba(255,255,255,0.7);font-size:13px">
                مراجعة إيصالات فودافون كاش، اعتماد الشحن، ومتابعة رصيد كل مستخدم وشحنه يدوياً
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <a href="/wallet.html" target="_blank" class="btn" style="background:rgba(245,166,35,0.15);color:#F5A623;border:1px solid rgba(245,166,35,0.3);border-radius:12px;font-weight:800;font-size:13px;text-decoration:none">
                🪙 صفحة المحفظة العامة
              </a>
              <button type="button" class="btn btn-outline" id="btn-refresh-coins-admin" style="font-size:13px;font-weight:700">
                🔄 تحديث
              </button>
            </div>
          </div>

          <!-- Quick Stats Grid -->
          <div class="stats-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;margin-bottom:22px">
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid ${pendingCount > 0 ? '#F5A623' : 'rgba(255,255,255,0.1)'};box-shadow:${pendingCount > 0 ? '0 0 16px rgba(245,166,35,0.25)' : 'none'}">
              <div style="font-size:12px;color:${pendingCount > 0 ? '#F5A623' : 'rgba(255,255,255,0.6)'};font-weight:800">بانتظار المراجعة والشحن ⏳</div>
              <div style="font-size:1.8rem;font-weight:900;color:#F5A623;margin-top:4px">${pendingCount}</div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(245,166,35,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">إجمالي رصيد المستخدمين الحالي 🪙</div>
              <div style="font-size:1.8rem;font-weight:900;color:#F5A623;margin-top:4px">${totalCirculatingCoins.toLocaleString('ar-EG')} <span style="font-size:13px;color:rgba(255,255,255,0.5)">(${usersWithCoinsCount} حساب)</span></div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(16,185,129,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">إجمالي الإيرادات المعتمدة</div>
              <div style="font-size:1.8rem;font-weight:900;color:#10B981;margin-top:4px">${totalEgp.toLocaleString('ar-EG')} <span style="font-size:14px">ج.م</span></div>
            </div>
            <div class="stat-card" style="background:#0F273D;padding:16px;border-radius:14px;border:1.5px solid rgba(56,189,248,0.3)">
              <div style="font-size:12px;color:rgba(255,255,255,0.6)">الذهبيات المشحونة عبر الباقات</div>
              <div style="font-size:1.8rem;font-weight:900;color:#38BDF8;margin-top:4px">${totalCoinsIssued.toLocaleString('ar-EG')} 🪙</div>
            </div>
          </div>

          <!-- Controls: Filter Tabs & Search -->
          <div style="background:#0F273D;border-radius:14px;padding:14px;border:1px solid rgba(255,255,255,0.08);margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm ${filter === 'pending' ? 'btn-primary' : 'btn-outline'} btn-cp-filter" data-status="pending" style="${filter === 'pending' ? 'background:#F5A623;border-color:#F5A623;color:#0B1E30;font-weight:800' : ''}">
                ⏳ قيد المراجعة (${pendingCount})
              </button>
              <button type="button" class="btn btn-sm ${filter === 'approved' ? 'btn-primary' : 'btn-outline'} btn-cp-filter" data-status="approved">
                ✅ تم الشحن (${approvedCount})
              </button>
              <button type="button" class="btn btn-sm ${filter === 'rejected' ? 'btn-primary' : 'btn-outline'} btn-cp-filter" data-status="rejected">
                ❌ مرفوض (${rejectedCount})
              </button>
              <button type="button" class="btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-outline'} btn-cp-filter" data-status="all">
                كل الطلبات (${totalCount})
              </button>
              <button type="button" class="btn btn-sm ${filter === 'balances' ? 'btn-primary' : 'btn-outline'} btn-cp-filter" data-status="balances" style="${filter === 'balances' ? 'background:#38BDF8;border-color:#38BDF8;color:#0B1E30;font-weight:800' : 'border-color:rgba(56,189,248,0.4);color:#38BDF8'}">
                👥 أرصدة كافة المستخدمين (${usersList.length})
              </button>
            </div>

            <div style="min-width:240px;flex:1;max-width:380px">
              <input type="search" id="input-search-coin-purchases" class="form-input" placeholder="${filter === 'balances' ? '🔍 بحث باسم، هاتف أو بريد المستخدم...' : '🔍 بحث باسم، هاتف، أو رقم المحول منه...'}" value="${escAttr(_adminCoinPurchasesSearch)}" style="padding:7px 12px;font-size:13px;border-radius:10px" />
            </div>
          </div>

          <!-- Content: Purchases Table OR Users Balances View -->
          ${_adminCoinPurchasesFilter === 'balances' ? `
            <!-- USERS BALANCES VIEW -->
            <div class="dashboard-table-wrapper" style="background:#0F273D;border-radius:14px;border:1px solid rgba(255,255,255,0.08);overflow:hidden">
              <table class="dashboard-table">
                <thead>
                  <tr>
                    <th style="width:60px">#</th>
                    <th>المستخدم</th>
                    <th>رصيد الذهبيات الحالي 🪙</th>
                    <th>الرتبة والولاء</th>
                    <th>إجمالي المكتسب</th>
                    <th>الأماكن المسجلة</th>
                    <th style="width:160px">إجراءات الرصيد</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredUsers.length === 0 ? `
                    <tr>
                      <td colspan="7" class="text-center" style="padding:48px 16px">
                        <div style="font-size:36px;margin-bottom:10px">👥</div>
                        <div style="font-weight:800;font-size:15px;color:#fff">لا يوجد مستخدمون مطابقون</div>
                        <div style="font-size:12.5px;color:rgba(255,255,255,0.6);margin-top:4px">
                          ${_adminCoinPurchasesSearch ? 'جرب البحث بكلمات مختلفة' : 'لا يوجد مستخدمون مسجلون بعد'}
                        </div>
                      </td>
                    </tr>
                  ` : filteredUsers.map((u, idx) => {
                    const uPoints = Number(u.points || 0);
                    const lvlInfo = getLoyaltyLevelInfo(uPoints);
                    const avatarUrl = u.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.displayName || u.name || 'U')}&background=0F273D&color=F5A623`;
                    return `
                      <tr data-user-id="${escAttr(u.id)}">
                        <td style="color:rgba(255,255,255,0.4);font-weight:800;font-size:12px">${idx + 1}</td>
                        <td>
                          <div style="display:flex;align-items:center;gap:10px">
                            <img src="${escAttr(avatarUrl)}" alt="Avatar" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1.5px solid ${uPoints > 0 ? '#F5A623' : 'rgba(255,255,255,0.2)'}" onerror="this.src='https://ui-avatars.com/api/?name=U&background=0F273D&color=fff'" />
                            <div>
                              <strong style="color:#fff;font-size:13.5px">${escHtml(u.displayName || u.name || 'مستخدم بدون اسم')}</strong>
                              <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">${escHtml(u.email || u.phone || u.id)}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(245,166,35,0.12);border:1px solid rgba(245,166,35,0.3);padding:4px 10px;border-radius:10px">
                            <span style="font-size:16px">🪙</span>
                            <span style="font-size:14px;font-weight:900;color:#F5A623">${uPoints.toLocaleString('ar-EG')} ذهبية</span>
                          </div>
                        </td>
                        <td>
                          <span class="badge" style="background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.15);font-weight:700;font-size:11.5px;padding:3px 8px">
                            ${lvlInfo.currentLevel.icon} ${lvlInfo.currentLevel.name}
                          </span>
                        </td>
                        <td>
                          <span style="font-size:12.5px;color:rgba(255,255,255,0.7)">${(Number(u.totalEarned) || 0).toLocaleString('ar-EG')} 🪙</span>
                        </td>
                        <td>
                          <span style="font-size:12.5px;color:rgba(255,255,255,0.7)">${Number(u.placesCount || 0).toLocaleString('ar-EG')} مكان</span>
                        </td>
                        <td>
                          <button type="button" class="btn btn-xs btn-open-user-points" data-uid="${escAttr(u.id)}" data-name="${escAttr(u.displayName || u.name || 'المستخدم')}" data-points="${uPoints}" style="background:rgba(245,166,35,0.18);border:1px solid #F5A623;color:#F5A623;font-weight:800;border-radius:8px;padding:5px 10px">
                            🪙 شحن / تعديل الرصيد
                          </button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <!-- PURCHASES TABLE -->
            <div class="dashboard-table-wrapper" style="background:#0F273D;border-radius:14px;border:1px solid rgba(255,255,255,0.08);overflow:hidden">
              <table class="dashboard-table">
                <thead>
                  <tr>
                    <th style="width:80px">إيصال التحويل</th>
                    <th>المستخدم الحساب</th>
                    <th>الباقة المطلوبة</th>
                    <th>المبلغ المحول</th>
                    <th>رقم محفظة فودافون كاش</th>
                    <th>تاريخ الطلب</th>
                    <th>الحالة</th>
                    <th style="width:190px">الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredPurchases.length === 0 ? `
                    <tr>
                      <td colspan="8" class="text-center" style="padding:48px 16px">
                        <div style="font-size:36px;margin-bottom:10px">🪙</div>
                        <div style="font-weight:800;font-size:15px;color:#fff">لا توجد طلبات شراء مطابقة</div>
                        <div style="font-size:12.5px;color:rgba(255,255,255,0.6);margin-top:4px">
                          ${_adminCoinPurchasesSearch ? 'جرب البحث بكلمات مختلفة' : 'لا توجد طلبات في هذا التبويب حالياً'}
                        </div>
                      </td>
                    </tr>
                  ` : filteredPurchases.map(p => {
                    const createdAtFormatted = p.created_at ? new Date(p.created_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : '-';
                    const isPending = p.status === 'pending';
                    const isApproved = p.status === 'approved';
                    const isRejected = p.status === 'rejected';

                    const userLivePoints = usersMap[p.user_id]?.points ?? p.current_points ?? 0;
                    const senderPhone = p.sender_phone || p.vodafone_sender_number || '';
                    const coinsCount = Number(p.coins || p.package_coins) || 0;

                    let statusBadge = '';
                    if (isPending) {
                      statusBadge = '<span class="badge" style="background:rgba(245,166,35,0.2);color:#F5A623;border:1px solid rgba(245,166,35,0.4);font-weight:800;padding:4px 10px;font-size:11.5px">⏳ بانتظار الشحن</span>';
                    } else if (isApproved) {
                      statusBadge = '<span class="badge" style="background:rgba(16,185,129,0.2);color:#10B981;border:1px solid rgba(16,185,129,0.4);font-weight:800;padding:4px 10px;font-size:11.5px">✅ تم الشحن</span>';
                    } else {
                      statusBadge = `<span class="badge" style="background:rgba(239,68,68,0.2);color:#EF4444;border:1px solid rgba(239,68,68,0.4);font-weight:800;padding:4px 10px;font-size:11.5px">❌ مرفوض</span>`;
                    }

                    return `
                      <tr data-purchase-id="${escAttr(p.id)}">
                        <td>
                          ${p.receipt_url ? `
                            <div class="receipt-thumb-wrap" style="position:relative;width:64px;height:64px;border-radius:10px;overflow:hidden;border:1.5px solid rgba(245,166,35,0.4);cursor:pointer;background:#000" data-img="${escAttr(p.receipt_url)}" title="اضغط لتكبير الإيصال">
                              <img src="${escAttr(p.receipt_url)}" alt="إيصال" style="width:100%;height:100%;object-fit:cover" />
                              <div style="position:absolute;inset:0;background:rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:16px;opacity:0;transition:opacity 0.2s" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0'">🔍</div>
                            </div>
                          ` : `
                            <div style="width:64px;height:64px;border-radius:10px;background:rgba(255,255,255,0.05);display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,0.4);font-size:11px;text-align:center">بدون إيصال</div>
                          `}
                        </td>
                        <td>
                          <strong style="color:#fff;font-size:13.5px">${escHtml(p.user_name || 'مستخدم')}</strong>
                          <div style="font-size:11.5px;color:rgba(255,255,255,0.6)">${escHtml(p.user_email || p.user_phone || p.user_id)}</div>
                          <div style="font-size:11px;color:#F5A623;margin-top:2px">الرصيد الحالي: <strong>${Number(userLivePoints).toLocaleString('ar-EG')} 🪙</strong></div>
                        </td>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px">
                            <span style="font-size:17px">🪙</span>
                            <div>
                              <strong style="color:#F5A623;font-size:14px">${coinsCount.toLocaleString('ar-EG')} ذهبية</strong>
                              <div style="font-size:10.5px;color:rgba(255,255,255,0.5)">${escHtml(p.package_id || '')}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <strong style="font-size:14px;color:#10B981">${Number(p.amount_egp).toLocaleString('ar-EG')} ج.م</strong>
                          <div style="font-size:10.5px;color:rgba(255,255,255,0.5)">فودافون كاش</div>
                        </td>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px">
                            <span style="direction:ltr;font-family:monospace;font-size:13px;font-weight:700;color:#38BDF8">${escHtml(senderPhone || '-')}</span>
                            ${senderPhone ? `
                              <button type="button" class="btn-copy-phone" data-phone="${escAttr(senderPhone)}" title="نسخ الرقم" style="background:none;border:none;color:rgba(255,255,255,0.7);cursor:pointer;font-size:13px;padding:2px">📋</button>
                            ` : ''}
                          </div>
                        </td>
                        <td>
                          <span style="font-size:12px;color:rgba(255,255,255,0.8)">${createdAtFormatted}</span>
                        </td>
                        <td>
                          ${statusBadge}
                          ${(isRejected && p.rejection_reason) ? `
                            <div style="font-size:11px;color:#EF4444;margin-top:4px;max-width:160px;line-height:1.3">${escHtml(p.rejection_reason)}</div>
                          ` : ''}
                        </td>
                        <td>
                          ${isPending ? `
                            <div style="display:flex;flex-direction:column;gap:6px">
                              <button type="button" class="btn btn-xs btn-approve-purchase" data-id="${escAttr(p.id)}" data-coins="${escAttr(coinsCount)}" data-name="${escAttr(p.user_name || 'المستخدم')}" style="background:#10B981;color:#fff;border:none;font-weight:800;border-radius:8px;padding:6px 12px;box-shadow:0 2px 8px rgba(16,185,129,0.3)">
                                قبول وشحن الرصيد ✅
                              </button>
                              <button type="button" class="btn btn-xs btn-reject-purchase" data-id="${escAttr(p.id)}" data-name="${escAttr(p.user_name || 'المستخدم')}" style="background:rgba(239,68,68,0.15);color:#EF4444;border:1px solid rgba(239,68,68,0.3);font-weight:700;border-radius:8px;padding:4px 10px">
                                رفض الطلب ❌
                              </button>
                            </div>
                          ` : `
                            <div style="font-size:11.5px;color:rgba(255,255,255,0.5)">
                              ${isApproved ? 'تمت إضافة الرصيد بنجاح' : 'تم الرفض'}
                            </div>
                          `}
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      // Event: Filter Pills
      $container.querySelectorAll('.btn-cp-filter').forEach(btn => {
        btn.addEventListener('click', () => {
          const st = btn.getAttribute('data-status');
          _adminCoinPurchasesFilter = st;
          renderUI();
        });
      });

      // Event: Search Input
      const searchInput = $container.querySelector('#input-search-coin-purchases');
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          _adminCoinPurchasesSearch = e.target.value;
          renderUI();
        });
      }

      // Event: Refresh
      $container.querySelector('#btn-refresh-coins-admin')?.addEventListener('click', () => {
        renderAdminCoinPurchases($container, _adminCoinPurchasesFilter);
      });

      // Event: Open User Points Modal (from User Balances View)
      $container.querySelectorAll('.btn-open-user-points').forEach(btn => {
        btn.addEventListener('click', () => {
          const uid = btn.getAttribute('data-uid');
          const name = btn.getAttribute('data-name');
          const curPts = parseInt(btn.getAttribute('data-points'), 10) || 0;
          openAdminUserPointsModal(uid, name, curPts, () => {
            renderAdminCoinPurchases($container, _adminCoinPurchasesFilter);
          });
        });
      });

      // Event: Copy Phone
      $container.querySelectorAll('.btn-copy-phone').forEach(btn => {
        btn.addEventListener('click', () => {
          const ph = btn.getAttribute('data-phone');
          if (ph && navigator.clipboard) {
            navigator.clipboard.writeText(ph);
            toast.success('تم نسخ الرقم: ' + ph);
          }
        });
      });

      // Event: View Receipt Full Resolution
      $container.querySelectorAll('.receipt-thumb-wrap').forEach(el => {
        el.addEventListener('click', () => {
          const imgUrl = el.getAttribute('data-img');
          if (!imgUrl) return;
          showModal({
            title: '🔎 إيصال التحويل البنكي / المحفظة',
            size: 'md',
            content: `
              <div style="text-align:center">
                <div style="max-height:75vh;overflow:auto;border-radius:12px;background:#000;padding:4px;border:1px solid rgba(255,255,255,0.1)">
                  <img src="${escAttr(imgUrl)}" alt="إيصال التحويل" style="max-width:100%;height:auto;border-radius:8px;display:block;margin:0 auto" />
                </div>
                <div style="margin-top:14px;display:flex;gap:10px;justify-content:center">
                  <a href="${escAttr(imgUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline">
                    فتح بالحجم الكامل في نافذة جديدة ↗
                  </a>
                </div>
              </div>
            `
          });
        });
      });

      // Event: Approve Purchase Request
      $container.querySelectorAll('.btn-approve-purchase').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const coins = btn.getAttribute('data-coins');
          const userName = btn.getAttribute('data-name');

          const ok = await showConfirm({
            title: 'تأكيد شحن الرصيد',
            message: `هل تأكدت من استلام المبلغ على محفظة فودافون كاش وتريد شحن (${Number(coins).toLocaleString('ar-EG')} ذهبية) فوراً لحساب ${userName}؟\nسيتم قيد المعاملة وزيادة رصيد المستخدم فوراً وإشعاره.`,
            confirmText: 'نعم، شحن الرصيد فوراً ✅',
            cancelText: 'تراجع'
          });
          if (!ok) return;

          try {
            btn.disabled = true;
            btn.textContent = 'جاري الشحن...';
            const tok = await getIdToken();
            await api.post(`/api/coins/purchases/${id}/review`, { action: 'approve' }, tok);
            toast.success(`تم شحن ${Number(coins).toLocaleString('ar-EG')} ذهبية بنجاح لحساب ${userName}! 🎉`);
            updateAdminNotificationBadges();
            renderAdminCoinPurchases($container, _adminCoinPurchasesFilter);
          } catch (err) {
            toast.error(err.message || 'فشل اعتماد الشحن');
            btn.disabled = false;
            btn.textContent = 'قبول وشحن الرصيد ✅';
          }
        });
      });

      // Event: Reject Purchase Request
      $container.querySelectorAll('.btn-reject-purchase').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const userName = btn.getAttribute('data-name');

          const reason = prompt(`الرجاء إدخال سبب رفض طلب شحن ${userName}:`, 'لم يتم العثور على التحويل في محفظة فودافون كاش أو الإيصال غير مطابق');
          if (reason === null) return; // user cancelled prompt

          try {
            btn.disabled = true;
            btn.textContent = 'جاري الرفض...';
            const tok = await getIdToken();
            await api.post(`/api/coins/purchases/${id}/review`, { action: 'reject', reason: reason.trim() }, tok);
            toast.info('تم رفض الطلب وتسجيل السبب');
            updateAdminNotificationBadges();
            renderAdminCoinPurchases($container, _adminCoinPurchasesFilter);
          } catch (err) {
            toast.error(err.message || 'فشل رفض الطلب');
            btn.disabled = false;
            btn.textContent = 'رفض الطلب ❌';
          }
        });
      });
    }

    renderUI();
  } catch (err) {
    console.error('[Admin Coin Purchases Error]:', err);
    $container.innerHTML = `
      <div class="empty-state" style="margin-top:40px">
        <span class="empty-state__icon">⚠️</span>
        <h3>تعذر تحميل بيانات الذهبيات والطلبات</h3>
        <p style="color:var(--danger)">${escHtml(err.message || 'خطأ في الاتصال بالخادم')}</p>
        <button class="btn btn-primary" onclick="window.refreshCurrentAdminSection()">إعادة المحاولة</button>
      </div>
    `;
  }
}


