<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Public Supplier Application Submission Endpoint
 * Route: POST /api/suppliers/apply.php
 *
 * Validates supplier onboarding payload and persists automatically to MySQL
 * `supplier_applications` so submissions appear immediately in `/admin`.
 */

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../parts/query_helpers.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست.',
            'İstek yöntemi desteklenmiyor.',
            'Method Not Allowed.'
        ),
    ], 405);
}

$companyName = normalizeTextInput($input['company_name'] ?? ($input['companyName'] ?? ''), 160);
$contactPerson = normalizeTextInput($input['contact_person'] ?? ($input['contactPerson'] ?? ''), 120);
$mobile = normalizeMobileInput($input['mobile_number'] ?? ($input['mobile'] ?? ''));
$email = normalizeEmailInput($input['email'] ?? '');
$city = normalizeTextInput($input['city'] ?? '', 100);
$notes = normalizeTextInput($input['notes'] ?? '', 1500);

$rawCats = $input['part_categories'] ?? ($input['partCategories'] ?? []);
$categoryCandidates = is_array($rawCats) ? $rawCats : (is_scalar($rawCats) ? explode(',', (string) $rawCats) : []);
$resolvedCategories = [];
foreach ($categoryCandidates as $catItem) {
    if (!is_scalar($catItem)) {
        continue;
    }
    $norm = normalizePartCategoryFilter((string) $catItem);
    if (is_string($norm) && !in_array($norm, $resolvedCategories, true)) {
        $resolvedCategories[] = $norm;
    }
}

$fieldErrors = [];
if (strlen($companyName) < 2) {
    $fieldErrors['companyName'] = trMsg($lang, 'نام شرکت یا فروشگاه تامین‌کننده الزامی است.', 'Firma veya mağaza adı zorunludur.', 'Company or store name is required.');
}
if (strlen($contactPerson) < 3) {
    $fieldErrors['contactPerson'] = trMsg($lang, 'نام مسئول هماهنگی الزامی است.', 'Yetkili kişi adı zorunludur.', 'Contact person name is required.');
}
if (($mobErr = validateMobileField($mobile, $lang)) !== null) {
    $fieldErrors['mobileNumber'] = $mobErr;
}
if (($emailErr = validateEmailField($email, $lang)) !== null) {
    $fieldErrors['email'] = $emailErr;
}
if (strlen($city) < 2) {
    $fieldErrors['city'] = trMsg($lang, 'نام شهر محل فعالیت الزامی است.', 'Şehir bilgisi zorunludur.', 'City of operation is required.');
}
if (empty($resolvedCategories)) {
    $fieldErrors['partCategories'] = trMsg($lang, 'حداقل یک دسته‌بندی قطعات رنو انتخاب کنید.', 'En az bir Renault parça kategorisi seçiniz.', 'Select at least one Renault spare parts category.');
}

if (!empty($fieldErrors)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'fieldErrors' => $fieldErrors,
        'error' => (string) reset($fieldErrors),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $referenceCode = 'SUP-' . random_int(100000, 999999);

    $stmt = $pdo->prepare(
        'INSERT INTO supplier_applications (
            reference_code, company_name, contact_person, mobile, email, city, part_categories, notes, status
         ) VALUES (
            :reference_code, :company_name, :contact_person, :mobile, :email, :city, :part_categories, :notes, :status
         )'
    );
    $stmt->bindValue(':reference_code', $referenceCode, PDO::PARAM_STR);
    $stmt->bindValue(':company_name', $companyName, PDO::PARAM_STR);
    $stmt->bindValue(':contact_person', $contactPerson, PDO::PARAM_STR);
    $stmt->bindValue(':mobile', $mobile, PDO::PARAM_STR);
    $stmt->bindValue(':email', $email, PDO::PARAM_STR);
    $stmt->bindValue(':city', $city, PDO::PARAM_STR);
    $stmt->bindValue(':part_categories', implode(',', $resolvedCategories), PDO::PARAM_STR);
    $stmt->bindValue(':notes', $notes, PDO::PARAM_STR);
    $stmt->bindValue(':status', 'pending', PDO::PARAM_STR);
    $stmt->execute();

    $insertedId = (int) $pdo->lastInsertId();

    sendJson([
        'ok' => true,
        'success' => true,
        'id' => $insertedId,
        'referenceCode' => $referenceCode,
        'reference_code' => $referenceCode,
        'message' => trMsg(
            $lang,
            "درخواست همکاری تامین‌کننده با کد پیگیری {$referenceCode} با موفقیت ثبت شد. کارشناسان بازرگانی رنوآرمان با شما تماس خواهند گرفت.",
            "Tedarikçi başvurunuz {$referenceCode} takip koduyla başarıyla kaydedildi. RENOARMAN ticari ekibimiz sizinle iletişime geçecektir.",
            "Your supplier application has been submitted with reference code {$referenceCode}. Our RENOARMAN procurement team will contact you shortly."
        ),
    ], 201);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/suppliers/apply.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت درخواست همکاری تامین‌کننده.',
            'Tedarikçi başvurusu kaydedilirken sunucu hatası oluştu.',
            'Server error while submitting supplier application.'
        ),
    ], 500);
}
