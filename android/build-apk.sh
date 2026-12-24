#!/usr/bin/env bash
# Builds dist-single into an installable Android APK (WebView shell). Needs: aapt, dalvik-exchange, zipalign, apksigner, android-sdk-platform-23, JDK.
set -euo pipefail
cd "$(dirname "$0")"
ROOT=..
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT"/{gen,obj,assets/www}

(cd "$ROOT" && node build.mjs --single >/dev/null)
cp "$ROOT/dist-single/index.html" "$OUT/assets/www/index.html"

aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$JAR"
javac -nowarn --release 8 -classpath "$JAR" -d "$OUT/obj" $(find src "$OUT/gen" -name '*.java') 2>&1 | grep -v 'warning' || true
dalvik-exchange --dex --output="$OUT/classes.dex" "$OUT/obj"
aapt package -f -M AndroidManifest.xml -S res -A "$OUT/assets" -I "$JAR" -F "$OUT/app.unsigned.apk"
(cd "$OUT" && aapt add app.unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/app.unsigned.apk" "$OUT/app.aligned.apk"

KS=keystore/jikgwan-test.jks
if [ ! -f "$KS" ]; then
  mkdir -p keystore
  keytool -genkeypair -keystore "$KS" -storepass jikgwan-test -keypass jikgwan-test -alias jikgwan \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Jikgwan Test" >/dev/null 2>&1
fi
apksigner sign --ks "$KS" --ks-pass pass:jikgwan-test --key-pass pass:jikgwan-test --ks-key-alias jikgwan \
  --out "$ROOT/jikgwan.apk" "$OUT/app.aligned.apk"
apksigner verify "$ROOT/jikgwan.apk" && echo "OK -> $(cd $ROOT && pwd)/jikgwan.apk ($(du -h $ROOT/jikgwan.apk | cut -f1))"
