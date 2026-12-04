/**
 * TK-02: đọc ngay khi nạp trang, trước khi supabase-js xoá token khỏi địa chỉ,
 * để không lỡ sự kiện PASSWORD_RECOVERY phát ra sớm.
 */
export const openedFromRecoveryLink = typeof window !== 'undefined' && /[#&]type=recovery(&|$)/.test(window.location.hash);
