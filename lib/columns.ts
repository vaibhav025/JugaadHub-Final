// Explicit column lists for client-side reads. Private columns (rental OTPs, wallet balances,
// emails) are not readable by browsers under the database grants, so `select("*")` would fail.

export const RENTAL_COLUMNS =
  "id, product_id, renter_id, owner_id, rental_days, total_rent, deposit, total_amount, status, created_at, updated_at, platform_fee, renter_name, before_image, after_image, payment_method, offered_price, offer_status, started_at, expected_return_at, product_name, otp_verified_at, completed_at, handed_over_at, returned_at, rent_released_at, cancelled_at, cancelled_by, dispute_status, dispute_reason, disputed_at, disputed_by, dispute_note, deposit_to_owner, late_fee, ext_status, ext_days, condition_ok, condition_note, condition_at, start_date, end_date, meet_at, meet_place, meet_status, meet_by";

export const PUBLIC_PROFILE_COLUMNS = "id, full_name, is_verified, role";
