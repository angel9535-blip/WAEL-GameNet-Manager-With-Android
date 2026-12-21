; =============================================================================
; کتابخانه‌های مورد نیاز NSIS (MUI2، دیالوگ‌های سفارشی، شرط‌ها و منطق نصب)
; =============================================================================
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "WinMessages.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

; =============================================================================
; تنظیمات متون فارسی برای صفحات خوش‌آمدگویی و پایان نصب
; =============================================================================
!define MUI_WELCOMEPAGE_TITLE "خوش آمدید به نصب نرم‌افزار مدیریت گیم‌نت"
!define MUI_WELCOMEPAGE_TEXT "این راهنما شما را در مراحل نصب و راه‌اندازی سامانه جامع مدیریت، تایمر، بوفه و حسابداری گیم‌نت همراهی می‌کند.$\r$\n$\r$\nدر مراحل بعدی می‌توانید مسیر نصب و نام اختصاصی گیم‌نت خود را وارد نمایید.$\r$\n$\r$\nبرای ادامه روی دکمه بعدی کلیک کنید."
!define MUI_FINISHPAGE_TITLE "نصب با موفقیت به پایان رسید"
!define MUI_FINISHPAGE_TEXT "نرم‌افزار مدیریت و صندوق گیم‌نت با موفقیت روی سیستم شما نصب شد.$\r$\n$\r$\nبرای بستن این پنجره روی دکمه پایان کلیک کنید."
!define MUI_FINISHPAGE_RUN_TEXT "اجرای خودکار برنامه پس از خروج از نصب‌کننده"

; =============================================================================
; افزودن زبان فارسی به رابط کاربری MUI2 و ترجمه کامل پیام‌های نصب‌کننده
; =============================================================================
!macro customHeader
  !insertmacro MUI_LANGUAGE "Farsi"

  LangString chooseInstallationOptions ${LANG_FARSI} "انتخاب نوع نصب"
  LangString chooseUninstallationOptions ${LANG_FARSI} "انتخاب گزینه حذف برنامه"
  LangString whichInstallationShouldBeRemoved ${LANG_FARSI} "کدام نسخه از برنامه حذف شود؟"
  LangString whoShouldThisApplicationBeInstalledFor ${LANG_FARSI} "برنامه برای چه کاربرانی روی این سیستم نصب شود؟"
  LangString selectUserMode ${LANG_FARSI} "لطفاً مشخص کنید برنامه برای تمام کاربران ویندوز یا فقط کاربر فعلی نصب شود:"
  LangString whichInstallationRemove ${LANG_FARSI} "این نرم‌افزار هم برای کل سیستم و هم برای کاربر فعلی نصب شده است.$\r$\nکدام مورد حذف شود؟"
  LangString freshInstallForAll ${LANG_FARSI} "نصب جدید برای تمام کاربران ویندوز (نیازمند دسترسی مدیر سیستم / Administrator)"
  LangString freshInstallForCurrent ${LANG_FARSI} "نصب جدید فقط برای کاربر فعلی ویندوز"
  LangString onlyForMe ${LANG_FARSI} "فقط برای &من (کاربر فعلی)"
  LangString forAll ${LANG_FARSI} "برای تمام &کاربران این رایانه"
  LangString loginWithAdminAccount ${LANG_FARSI} "برای ادامه این عملیات باید با حساب کاربری دارای دسترسی مدیر (Administrator) وارد ویندوز شده باشید..."
  LangString perUserInstallExists ${LANG_FARSI} "نسخه اختصاصی کاربر از قبل نصب شده است: "
  LangString perUserInstall ${LANG_FARSI} "نسخه نصب‌شده برای کاربر فعلی: "
  LangString perMachineInstallExists ${LANG_FARSI} "نسخه عمومی سیستم از قبل نصب شده است: "
  LangString perMachineInstall ${LANG_FARSI} "نسخه نصب‌شده برای کل سیستم: "
  LangString reinstallUpgrade ${LANG_FARSI} "نصب مجدد یا به‌روزرسانی نسخه قبلی انجام خواهد شد."
  LangString uninstall ${LANG_FARSI} "نرم‌افزار به صورت کامل حذف خواهد شد."
  LangString win7Required ${LANG_FARSI} "برای اجرای این برنامه به ویندوز ۷ یا بالاتر نیاز دارید."
  LangString x64WinRequired ${LANG_FARSI} "برای نصب این نسخه به ویندوز ۶۴ بیتی نیاز است."
  LangString appRunning ${LANG_FARSI} "برنامه ${PRODUCT_NAME} در حال اجرا است.$\r$\nبرای بستن خودکار و ادامه روی تایید (OK) کلیک کنید."
  LangString appCannotBeClosed ${LANG_FARSI} "بستن خودکار ${PRODUCT_NAME} انجام نشد.$\r$\nلطفاً برنامه را به صورت دستی ببندید و سپس دکمه تلاش مجدد را بزنید."
  LangString installing ${LANG_FARSI} "در حال نصب فایل‌های برنامه، لطفاً شکیبا باشید..."
  LangString areYouSureToUninstall ${LANG_FARSI} "آیا از حذف کامل برنامه ${PRODUCT_NAME} مطمئن هستید؟"
  LangString decompressionFailed ${LANG_FARSI} "استخراج فایل‌های نصب با خطا مواجه شد. لطفاً نصب‌کننده را دوباره اجرا کنید."
  LangString uninstallFailed ${LANG_FARSI} "حذف فایل‌های نسخه قبلی انجام نشد. لطفاً نصب‌کننده را مجدداً اجرا کنید."
  LangString MULTIUSER_TEXT_INSTALLMODE_TITLE ${LANG_FARSI} "انتخاب کاربران برای نصب"
  LangString MULTIUSER_TEXT_INSTALLMODE_SUBTITLE ${LANG_FARSI} "تعیین کنید که برنامه ${PRODUCT_NAME} برای کدام کاربران نصب شود."
  LangString MULTIUSER_TEXT_INSTALLMODE_TOP ${LANG_FARSI} "انتخاب کنید که می‌خواهید ${PRODUCT_NAME} برای تمام کاربران این رایانه نصب شود یا فقط برای حساب کاربری فعلی شما:"
  LangString MULTIUSER_TEXT_INSTALLMODE_ALLUSERS ${LANG_FARSI} "نصب برای تمام کاربران این رایانه"
  LangString MULTIUSER_TEXT_INSTALLMODE_CURRENTUSER ${LANG_FARSI} "نصب فقط برای کاربر فعلی"
!macroend

; اجبار زبان پیش‌فرض نصب‌کننده و حذف‌کننده به فارسی
!macro preInit
  StrCpy $LANGUAGE ${LANG_FARSI}
!macroend

!macro customInit
  StrCpy $LANGUAGE ${LANG_FARSI}
!macroend

!macro customUnInit
  StrCpy $LANGUAGE ${LANG_FARSI}
!macroend

!ifndef BUILD_UNINSTALLER
  Var ShopNameDialog
  Var ShopNameLabel
  Var ShopNameHintLabel
  Var ShopNameText
  Var ShopNameValue

  !macro customWelcomePage
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    Page custom ShopNamePageCreate ShopNamePageLeave
  !macroend

  Function ShopNamePageCreate
    !insertmacro MUI_HEADER_TEXT "تنظیم نام اختصاصی گیم‌نت" "نام مجموعه یا گیم‌نت خود را برای نمایش در برنامه وارد کنید"
    nsDialogs::Create 1018
    Pop $ShopNameDialog
    ${If} $ShopNameDialog == error
      Abort
    ${EndIf}

    ReadRegStr $ShopNameValue HKCU "Software\WaelGameNetManager" "ShopName"

    ${NSD_CreateLabel} 0 8u 100% 20u "نام گیم‌نت یا باشگاه (در منوی برنامه، فاکتورها و صفحه قفل نمایش داده می‌شود):"
    Pop $ShopNameLabel

    ${NSD_CreateText} 0 32u 100% 15u "$ShopNameValue"
    Pop $ShopNameText

    ${NSD_CreateLabel} 0 56u 100% 26u "این نام را پس از نصب نیز می‌توانید در بخش «تنظیمات» برنامه تغییر دهید یا با سیستم‌های کلاینت همگام کنید."
    Pop $ShopNameHintLabel

    nsDialogs::Show
  FunctionEnd

  Function ShopNamePageLeave
    ${NSD_GetText} $ShopNameText $ShopNameValue
    ${If} $ShopNameValue != ""
      WriteRegStr HKCU "Software\WaelGameNetManager" "ShopName" "$ShopNameValue"
    ${EndIf}
  FunctionEnd
!endif
