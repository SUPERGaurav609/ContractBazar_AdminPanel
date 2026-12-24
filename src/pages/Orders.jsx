import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Table, 
  Thead, 
  Tbody, 
  Tr, 
  Th, 
  Td, 
  Skeleton, 
  Stack 
} from '@chakra-ui/react';
import { 
  FiSearch, 
  FiTruck, 
  FiChevronLeft, 
  FiChevronRight, 
  FiEye, 
  FiEdit2,
  FiRefreshCw, 
  FiPlus, 
  FiTrash2
} from 'react-icons/fi';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import { adminPanelApi } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

const DEFAULT_ORDER_STATUSES = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Picked Up',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const getStatusPillClass = (status) => {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 focus:ring-emerald-300';
    case 'Cancelled':
    case 'Rejected':
      return 'bg-red-50 text-red-700 border-red-200 focus:ring-red-300';
    case 'Out for Delivery':
    case 'In Transit':
    case 'Dispatched':
    case 'Picked Up':
      return 'bg-blue-50 text-blue-700 border-blue-200 focus:ring-blue-300';
    case 'Order Confirmed':
    case 'Confirmed':
    case 'Processing':
    case 'Packed':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 focus:ring-indigo-300';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200 focus:ring-amber-300';
  }
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export default function Orders() {
  const { t, isEnglish } = useLanguage();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const prevQueryRef = useRef(searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState('All');
  const [statusSummary, setStatusSummary] = useState({
    totalCount: 0,
    availableStatuses: DEFAULT_ORDER_STATUSES.map((status) => ({ status, count: 0 })),
    editableStatuses: DEFAULT_ORDER_STATUSES,
  });
  const [page, setPage] = useState(1);
  const itemsPerPage = 8;

  const fetchOrders = async (overrideSearch) => {
    try {
      setLoading(true);
      const effectiveSearch = typeof overrideSearch === 'string' ? overrideSearch : searchTerm;
      const res = await adminPanelApi.getOrders({
        status: statusFilter,
        search: effectiveSearch,
      });
      if (res.success) {
        const fetchedOrders = res.orders || [];
        setOrders(fetchedOrders);
        if (res.statusSummary) {
          setStatusSummary({
            totalCount: res.statusSummary.totalCount ?? fetchedOrders.length,
            availableStatuses:
              Array.isArray(res.statusSummary.availableStatuses) &&
              res.statusSummary.availableStatuses.length > 0
                ? res.statusSummary.availableStatuses
                : DEFAULT_ORDER_STATUSES.map((status) => ({ status, count: 0 })),
            editableStatuses:
              Array.isArray(res.statusSummary.editableStatuses) &&
              res.statusSummary.editableStatuses.length > 0
                ? res.statusSummary.editableStatuses
                : DEFAULT_ORDER_STATUSES,
          });
        }
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
      toast.error((isEnglish ? 'Failed to load orders: ' : 'ऑर्डर्स लोड करने में त्रुटि: ') + (err.message || 'Server error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [statusFilter]);

  useEffect(() => {
    const q = searchParams.get('search') ?? '';
    if (q !== prevQueryRef.current) {
      prevQueryRef.current = q;
      setSearchTerm(q);
      setPage(1);
      fetchOrders(q);
    }
  }, [searchParams]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchOrders();
  };

  const totalPages = Math.ceil(orders.length / itemsPerPage) || 1;
  const currentOrders = orders.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const handleInlineStatusChange = async (order, nextStatus) => {
    if (!nextStatus || nextStatus === order.status) return;
    try {
      setUpdatingOrderId(order._id);
      await adminPanelApi.updateOrderStatus(order._id, { status: nextStatus });
      toast.success(
        isEnglish
          ? `Order #${order.orderId} updated to ${nextStatus}`
          : `ऑर्डर #${order.orderId} का स्टेटस "${nextStatus}" अपडेट हो गया`
      );
      fetchOrders();
    } catch (err) {
      toast.error(err.message || 'Status update failed');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleViewOrder = (order) => {
    const advPct = order.advancePercentage ?? 25;
    const matAmt =
      order.materialAmount > 0
        ? order.materialAmount
        : Math.max(0, (order.totalAmount || 0) - (order.deliveryCharge || 0));
    const advAmt =
      order.advanceAmount > 0
        ? order.advanceAmount
        : Math.round((matAmt * advPct) / 100);
    const advMode =
      order.advancePaymentMode ||
      (order.paymentMode === 'Online' || (order.advancePaid || 0) > 0 ? 'Online' : 'COD');
    const advStatus =
      order.advancePaymentStatus ||
      ((order.advancePaid || 0) > 0 ? 'Paid' : 'Pending (COD)');
    const balAmt =
      order.balanceAmount != null
        ? order.balanceAmount
        : Math.max(0, (order.totalAmount || 0) - (order.advancePaid || 0));

    const timelineHtml =
      Array.isArray(order.timeline) && order.timeline.length > 0
        ? `<div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0;">
             <p style="font-weight: 700; margin-bottom: 4px;">${isEnglish ? 'Status Timeline:' : 'स्टेटस टाइमलाइन:'}</p>
             <ul style="padding-left: 16px; margin: 0; font-size: 12px; color: #475569;">
               ${order.timeline
                 .slice(-4)
                 .map(
                   (step) =>
                     `<li><b>${escapeHtml(step.title || step.status)}</b>${
                       step.time ? ` — ${new Date(step.time).toLocaleString()}` : ''
                     }</li>`
                 )
                 .join('')}
             </ul>
           </div>`
        : '';

    Swal.fire({
      title: `${isEnglish ? 'Order #' : 'आर्डर #'}${escapeHtml(order.orderId)}`,
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.8;">
          <p><strong>${t('lblCustomer')}</strong> ${escapeHtml(order.customer)} (+91 ${escapeHtml(order.customerPhone)})</p>
          <p><strong>${t('lblVendor')}</strong> ${escapeHtml(order.vendor)}</p>
          <p><strong>${t('lblItems')}</strong> ${escapeHtml(order.items)}</p>
          <p><strong>${t('lblSiteAddress')}</strong> ${escapeHtml(order.siteAddress || 'N/A')}</p>
          <p><strong>${t('lblDriver')}</strong> ${escapeHtml(order.driver || t('notAssignedYet'))}${order.vehicleNumber ? ` (${escapeHtml(order.vehicleNumber)})` : ''}</p>
          <p><strong>${t('lblDeliveryOtp')}</strong> <span style="font-family: monospace; font-weight: bold; color: #0052CC;">${escapeHtml(order.deliveryOtp || '4826')}</span></p>
          <hr style="margin: 10px 0; border: none; border-top: 1px solid #e2e8f0;">
          <p><strong>${isEnglish ? 'Material Rate:' : 'मटेरियल मूल्य:'}</strong> ₹${matAmt.toLocaleString()} | <strong>${isEnglish ? 'Delivery:' : 'डिलीवरी:'}</strong> ₹${(order.deliveryCharge || 0).toLocaleString()}</p>
          <p><strong>${t('lblTotalOrderAmount')}</strong> ₹${(order.totalAmount || 0).toLocaleString()}</p>
          <div style="margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: #eff6ff; border: 1px solid #bfdbfe;">
            <p style="margin:0;"><strong>${advPct}% ${isEnglish ? 'Material Advance:' : 'मटेरियल एडवांस:'}</strong> ₹${advAmt.toLocaleString()} <span style="font-weight:700; color:${advStatus === 'Paid' ? '#16a34a' : '#d97706'};">(${escapeHtml(advMode)} • ${escapeHtml(advStatus)})</span></p>
            <p style="margin:2px 0 0;"><strong>${isEnglish ? 'Paid Upfront:' : 'अग्रिम जमा:'}</strong> ₹${(order.advancePaid || 0).toLocaleString()} &nbsp;|&nbsp; <strong>${isEnglish ? 'Balance Due:' : 'बाकी राशि:'}</strong> <span style="font-weight:700; color:${balAmt > 0 ? '#d97706' : '#16a34a'};">₹${balAmt.toLocaleString()}</span></p>
          </div>
          <p><strong>${t('lblAdminCommission')}</strong> ₹${order.adminCommission || 0}</p>
          <p><strong>${t('lblPaymentMode')}</strong> ${escapeHtml(order.paymentMode)} (${escapeHtml(order.paymentStatus || 'Pending')})</p>
          <p><strong>${t('lblOrderStatus')}</strong> <b>${escapeHtml(order.status)}</b>${order.internalStatus ? ` <span style="color:#64748b;">(${escapeHtml(order.internalStatus)})</span>` : ''}</p>
          ${timelineHtml}
        </div>
      `,
      showCancelButton: true,
      cancelButtonText: t('close'),
      confirmButtonText: t('updateOrderStatusTitle'),
      confirmButtonColor: '#0052CC',
      cancelButtonColor: '#64748b',
    }).then((result) => {
      if (result.isConfirmed) {
        handleUpdateStatus(order);
      }
    });
  };

  const handleUpdateStatus = (order) => {
    const statusList = Array.from(
      new Set([...(statusSummary.editableStatuses || DEFAULT_ORDER_STATUSES), order.status].filter(Boolean))
    );
    const optionsHtml = statusList
      .map(
        (st) =>
          `<option value="${escapeHtml(st)}" ${st === order.status ? 'selected' : ''}>${escapeHtml(st)}</option>`
      )
      .join('');

    Swal.fire({
      title: `${t('updateOrderStatusTitle')} (#${escapeHtml(order.orderId)})`,
      html: `
        <div style="text-align: left; font-size: 12px; display: flex; flex-direction: column; gap: 10px;">
          <div>
            <label style="display:block; font-weight:700; margin-bottom:4px;">${isEnglish ? 'Order Status' : 'ऑर्डर स्टेटस'}</label>
            <select id="swal-status-select" class="swal2-input" style="margin: 0; width: 100%; font-size: 13px;">
              ${optionsHtml}
            </select>
          </div>
          <div>
            <label style="display:block; font-weight:700; margin-bottom:4px;">${isEnglish ? 'Driver Name (Optional)' : 'ड्राइवर नाम (वैकल्पिक)'}</label>
            <input id="swal-status-driver" class="swal2-input" value="${escapeHtml(order.driver && order.driver !== 'Not Assigned' ? order.driver : '')}" placeholder="${isEnglish ? 'e.g. Ramesh Kumar' : 'उदा. रमेश कुमार'}" style="margin: 0; width: 100%; font-size: 13px;">
          </div>
          <div>
            <label style="display:block; font-weight:700; margin-bottom:4px;">${isEnglish ? 'Note / Cancel Reason (Optional)' : 'नोट / रद्द करने का कारण (वैकल्पिक)'}</label>
            <input id="swal-status-reason" class="swal2-input" placeholder="${isEnglish ? 'Optional update note...' : 'वैकल्पिक विवरण...'}" style="margin: 0; width: 100%; font-size: 13px;">
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonColor: '#0052CC',
      cancelButtonColor: '#64748b',
      confirmButtonText: t('update'),
      cancelButtonText: t('cancel'),
      preConfirm: () => {
        const nextStatus = document.getElementById('swal-status-select')?.value;
        const driverVal = document.getElementById('swal-status-driver')?.value?.trim();
        const reasonVal = document.getElementById('swal-status-reason')?.value?.trim();
        return {
          status: nextStatus,
          ...(driverVal ? { driver: driverVal } : {}),
          ...(reasonVal ? { reason: reasonVal } : {}),
        };
      },
    }).then(async (result) => {
      if (result.isConfirmed && result.value?.status) {
        try {
          setUpdatingOrderId(order._id);
          await adminPanelApi.updateOrderStatus(order._id, result.value);
          toast.success(t('orderStatusUpdatedSuccess'));
          fetchOrders();
        } catch (err) {
          toast.error(err.message || 'Status update failed');
        } finally {
          setUpdatingOrderId(null);
        }
      }
    });
  };

  const handleDeleteOrder = (order) => {
    Swal.fire({
      title: t('deleteOrderTitle'),
      text: `${order.orderId} - ${order.customer} (₹${order.totalAmount})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: t('delete'),
      cancelButtonText: t('cancel'),
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await adminPanelApi.deleteOrder(order._id);
          toast.success(t('orderDeletedSuccess'));
          fetchOrders();
        } catch (err) {
          toast.error(err.message || 'Delete failed');
        }
      }
    });
  };

  const handleCreateOrderModal = () => {
    Swal.fire({
      title: t('createOrderBtn'),
      html: `
        <div style="text-align: left; font-size: 12px; display: flex; flex-direction: column; gap: 8px;">
          <label><b>${isEnglish ? 'Customer Name:' : 'ग्राहक का नाम:'}</b></label>
          <input id="swal-order-cust" class="swal2-input" placeholder="उदा. अमित सिंह (ठेकेदार)" style="margin: 0; width: 100%;">

          <label><b>${isEnglish ? 'Customer Phone:' : 'ग्राहक मोबाइल:'}</b></label>
          <input id="swal-order-phone" class="swal2-input" placeholder="9876543210" style="margin: 0; width: 100%;">

          <label><b>${isEnglish ? 'Vendor / Bhattha Name:' : 'संबद्ध भट्ठा / दुकान:'}</b></label>
          <input id="swal-order-vendor" class="swal2-input" placeholder="उदा. माँ भवानी ईंट उद्योग" style="margin: 0; width: 100%;">

          <label><b>${isEnglish ? 'Materials & Qty:' : 'सामग्री एवं मात्रा:'}</b></label>
          <input id="swal-order-items" class="swal2-input" placeholder="उदा. 4000 अव्वल ईंटें + 1 ट्रॉली मौरंग" style="margin: 0; width: 100%;">

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div>
              <label><b>${isEnglish ? 'Total Amount (₹):' : 'कुल रकम (₹):'}</b></label>
              <input id="swal-order-amount" type="number" class="swal2-input" placeholder="28000" style="margin: 0; width: 100%;">
            </div>
            <div>
              <label><b>${isEnglish ? '25% Advance Mode:' : '25% एडवांस माध्यम:'}</b></label>
              <select id="swal-order-adv-pay" class="swal2-input" style="margin: 0; width: 100%;">
                <option value="Online">Advance Online (UPI/Card)</option>
                <option value="COD">Advance COD (Cash)</option>
              </select>
            </div>
          </div>

          <div>
            <label><b>${isEnglish ? 'Remaining Balance Payment Mode:' : 'बाकी राशि भुगतान विधि:'}</b></label>
            <select id="swal-order-pay" class="swal2-input" style="margin: 0; width: 100%;">
              <option value="COD">Balance on Delivery (COD)</option>
              <option value="Online">Full Online Paid (UPI/Card)</option>
            </select>
          </div>

          <label><b>${isEnglish ? 'Site Delivery Address:' : 'साइट डिलीवरी पता:'}</b></label>
          <input id="swal-order-site" class="swal2-input" placeholder="उदा. प्लॉट नं 12, सुल्तानपुर रोड, लखनऊ" style="margin: 0; width: 100%;">
        </div>
      `,
      showCancelButton: true,
      confirmButtonColor: '#0052CC',
      cancelButtonColor: '#64748b',
      confirmButtonText: t('save'),
      cancelButtonText: t('cancel'),
      preConfirm: () => {
        const customer = document.getElementById('swal-order-cust').value;
        const customerPhone = document.getElementById('swal-order-phone').value;
        const vendor = document.getElementById('swal-order-vendor').value;
        const items = document.getElementById('swal-order-items').value;
        const totalAmount = document.getElementById('swal-order-amount').value;
        const advancePaymentMode = document.getElementById('swal-order-adv-pay').value;
        const paymentMode = document.getElementById('swal-order-pay').value;
        const siteAddress = document.getElementById('swal-order-site').value;

        if (!customer || !customerPhone || !items || !totalAmount) {
          Swal.showValidationMessage(isEnglish ? 'Please fill required fields!' : 'कृपया आवश्यक विवरण भरें!');
          return false;
        }

        return {
          customer,
          customerPhone,
          vendor: vendor || 'Direct Contractor Store',
          items,
          totalAmount: Number(totalAmount),
          advancePaymentMode,
          balancePaymentMode: paymentMode,
          paymentMode,
          siteAddress,
        };
      }
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await adminPanelApi.createOrder(result.value);
          toast.success(isEnglish ? 'Order created successfully!' : 'आर्डर सफलतापूर्वक बनाया गया!');
          fetchOrders();
        } catch (err) {
          toast.error(err.message || 'Failed to create order');
        }
      }
    });
  };

  return (
    <div className="space-y-6 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('ordersTitle')}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {t('ordersSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <button
            onClick={handleCreateOrderModal}
            className="px-4 py-2 bg-primary hover:bg-primary-dark text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2"
          >
            <FiPlus size={16} />
            <span>{t('createOrderBtn')}</span>
          </button>
          <button
            onClick={fetchOrders}
            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-sm flex items-center gap-2"
          >
            <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{t('refresh')}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full md:w-96 flex gap-2">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
              <input 
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('searchOrderPlaceholder')}
                className="w-full bg-slate-50 pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:bg-white focus:border-primary focus:outline-none transition-all"
              />
            </div>
            <button type="submit" className="px-3 py-2 bg-primary text-white text-xs font-bold rounded-xl">
              {t('search')}
            </button>
          </form>

          <p className="text-[11px] font-semibold text-slate-500">
            {isEnglish
              ? 'Tip: Use the Status dropdown in any row or the Edit button to update order status.'
              : 'टिप: किसी भी ऑर्डर का स्टेटस बदलने के लिए स्टेटस ड्रॉपडाउन या एडिट बटन का उपयोग करें।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <button
            onClick={() => { setStatusFilter('All'); setPage(1); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              statusFilter === 'All'
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>{t('allOrders')}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                statusFilter === 'All' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
              }`}
            >
              {statusSummary.totalCount}
            </span>
          </button>

          {statusSummary.availableStatuses.map(({ status, count }) => (
            <button
              key={status}
              onClick={() => { setStatusFilter(status); setPage(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>{status}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  statusFilter === status ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8">
            <Stack spacing={4}>
              <Skeleton height="40px" />
              <Skeleton height="40px" />
              <Skeleton height="40px" />
            </Stack>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <FiTruck size={44} className="mx-auto mb-3 opacity-40 text-primary" />
            <p className="text-sm font-bold text-slate-700">{t('noOrdersFound')}</p>
            <p className="text-xs text-slate-400 mt-1">{t('noOrdersFoundSub')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table variant="simple" size="sm">
              <Thead bg="slate.50">
                <Tr>
                  <Th color="slate.500" fontSize="11px">{t('colOrderId')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colCustomer')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colVendor')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colItems')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colAmount')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colCommission')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('colPayment')}</Th>
                  <Th color="slate.500" fontSize="11px">{t('status')}</Th>
                  <Th color="slate.500" fontSize="11px" textAlign="right">{t('colViewDetails')}</Th>
                </Tr>
              </Thead>
              <Tbody>
                {currentOrders.map((order) => (
                  <Tr key={order._id} _hover={{ bg: 'slate.50' }}>
                    <Td fontWeight="bold" fontSize="12px" py={3}>
                      {order.orderId}
                    </Td>
                    <Td>
                      <p className="font-semibold text-xs text-slate-800">{order.customer}</p>
                      <p className="text-[11px] text-slate-400">+91 {order.customerPhone}</p>
                    </Td>
                    <Td fontSize="12px" color="slate.600">
                      {order.vendor}
                    </Td>
                    <Td fontSize="12px" maxW="200px" isTruncated>
                      {order.items}
                    </Td>
                    <Td fontWeight="bold" fontSize="12px">
                      ₹{order.totalAmount?.toLocaleString()}
                    </Td>
                    <Td fontWeight="bold" fontSize="12px" color="green.600">
                      ₹{order.adminCommission || 0}
                    </Td>
                    <Td fontSize="11px">
                      {(() => {
                        const advPct = order.advancePercentage ?? 25;
                        const matAmt =
                          order.materialAmount > 0
                            ? order.materialAmount
                            : Math.max(0, (order.totalAmount || 0) - (order.deliveryCharge || 0));
                        const advAmt =
                          order.advanceAmount > 0
                            ? order.advanceAmount
                            : Math.round((matAmt * advPct) / 100);
                        const advMode =
                          order.advancePaymentMode ||
                          (order.paymentMode === 'Online' || (order.advancePaid || 0) > 0 ? 'Online' : 'COD');
                        const advPaidFlag =
                          order.advancePaymentStatus === 'Paid' ||
                          (order.advancePaid || 0) > 0 ||
                          order.paymentMode === 'Online';
                        const balAmt =
                          order.balanceAmount != null
                            ? order.balanceAmount
                            : Math.max(0, (order.totalAmount || 0) - (order.advancePaid || 0));
                        return (
                          <div className="space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-bold ${
                                order.paymentMode === 'Online'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {order.paymentMode}
                            </span>
                            <p className="text-[10px] font-bold text-slate-700">
                              {advPct}% Adv: ₹{advAmt.toLocaleString()}{' '}
                              <span className={advPaidFlag ? 'text-emerald-600' : 'text-amber-600'}>
                                ({advMode}{advPaidFlag ? ' Paid' : ' COD'})
                              </span>
                            </p>
                            {balAmt > 0 && (
                              <p className="text-[10px] font-semibold text-slate-500">
                                Bal: ₹{balAmt.toLocaleString()}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </Td>
                    <Td>
                      <select
                        value={order.status || ''}
                        disabled={updatingOrderId === order._id}
                        onChange={(e) => handleInlineStatusChange(order, e.target.value)}
                        title={isEnglish ? 'Change order status' : 'ऑर्डर स्टेटस बदलें'}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 transition-all disabled:opacity-50 ${getStatusPillClass(order.status)}`}
                      >
                        {Array.from(
                          new Set([
                            ...(statusSummary.editableStatuses || DEFAULT_ORDER_STATUSES),
                            order.status,
                          ].filter(Boolean))
                        ).map((st) => (
                          <option key={st} value={st} className="bg-white text-slate-800">
                            {st}
                          </option>
                        ))}
                      </select>
                    </Td>
                    <Td textAlign="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleUpdateStatus(order)}
                          title={t('updateOrderStatusTitle')}
                          className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                        >
                          <FiEdit2 size={15} />
                        </button>
                        <button
                          onClick={() => handleViewOrder(order)}
                          title={t('viewFullDetails')}
                          className="p-1.5 text-slate-600 hover:text-primary hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <FiEye size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteOrder(order)}
                          title="Delete Order"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <FiTrash2 size={16} />
                        </button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
        )}

        {/* Pagination */}
        {orders.length > itemsPerPage && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{isEnglish ? `Showing ${(page - 1) * itemsPerPage + 1} - ${Math.min(page * itemsPerPage, orders.length)} of ${orders.length} orders` : `कुल ${orders.length} में से ${(page - 1) * itemsPerPage + 1} - ${Math.min(page * itemsPerPage, orders.length)} ऑर्डर्स`}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <FiChevronLeft size={16} />
              </button>
              <span className="font-bold text-slate-700">{t('page')} {page} / {totalPages}</span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <FiChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
