#!/usr/bin/env bash
# يقدّم بناءً مرفوعًا لمراجعة Apple: النسخة من MARKETING_VERSION في project.pbxproj، ورقم البناء أول وسيط.
# يستخدمه ios.yml (بعد الرفع) وios-submit.yml (بناء مرفوع سابقًا). يحتاج KEY_JSON (مفتاح App Store Connect بصيغة JSON).
# ينتظر انتهاء معالجة هذا البناء بالذات ثم يرفع نصوص fastlane/metadata (ومعها release_notes.txt) ويقدّمه.
# الإصدار بعد الموافقة يدوي في App Store Connect.
set -euo pipefail
BUILD="${1:?build number}"
VERSION=$(grep -m1 'MARKETING_VERSION' ios/App/App.xcodeproj/project.pbxproj | sed 's/[^0-9.]//g')
echo "Submitting version $VERSION, build $BUILD"
command -v fastlane >/dev/null || brew install fastlane

WORK="${RUNNER_TEMP:-/tmp}/ios-submit"
mkdir -p "$WORK/fastlane"
cat > "$WORK/fastlane/Fastfile" <<'RB'
lane :wait_build do |o|
  Spaceship::ConnectAPI.token = Spaceship::ConnectAPI::Token.from(filepath: ENV["KEY_JSON"])
  app = Spaceship::ConnectAPI::App.find(o[:bundle]) || UI.user_error!("App not found")
  FastlaneCore::BuildWatcher.wait_for_build_processing_to_be_complete(
    app_id: app.id, platform: "IOS", app_version: o[:version].to_s, build_version: o[:build].to_s,
    poll_interval: 30, return_spaceship_testflight_build: false
  )
end
RB
(cd "$WORK" && fastlane wait_build bundle:sa.edu.andalus.portal version:"$VERSION" build:"$BUILD")

# contentRightsDeclaration and the IDFA answer were set with 1.0 and cannot change now; export compliance is in Info.plist
fastlane deliver \
  --api_key_path "$KEY_JSON" \
  --app_identifier sa.edu.andalus.portal --platform ios --app_version "$VERSION" --build_number "$BUILD" \
  --metadata_path fastlane/metadata --skip_screenshots true --skip_binary_upload true \
  --primary_category BUSINESS \
  --submit_for_review true --automatic_release false \
  --run_precheck_before_submit false --force true
