#!/usr/bin/env bash
# Monta o aplicativo: android/montar.sh → olhar-que-fala.apk
# Precisa do JDK 17+ e de ANDROID_HOME com platforms;android-34 e build-tools;34.0.0.
set -euo pipefail
cd "$(dirname "$0")"
BT="$ANDROID_HOME/build-tools/34.0.0"; PLAT="$ANDROID_HOME/platforms/android-34/android.jar"
S=saida; rm -rf $S; mkdir -p $S/classes $S/assets
cp -r ../web/. $S/assets/
"$BT/aapt2" compile --dir res -o $S/res.zip
"$BT/aapt2" link -I "$PLAT" --manifest AndroidManifest.xml -A $S/assets \
  --min-sdk-version 24 --target-sdk-version 34 --version-code 3 --version-name 0.3 \
  -o $S/base.apk $S/res.zip --java $S/gen
# -parameters evita uma falha do d8 34 com JDK 21 ou mais novo
javac -parameters --release 11 -cp "$PLAT" -d $S/classes $(find src $S/gen -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$PLAT" --output $S $(find $S/classes -name '*.class')
(cd $S && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 $S/base.apk $S/alinhado.apk
# Chave de teste. Guarde-a: só com a mesma chave uma versão nova instala por cima da antiga.
[ -f teste.keystore ] || keytool -genkeypair -keystore teste.keystore -storepass olharteste -keypass olharteste \
  -alias teste -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Olhar que Fala (teste)"
"$BT/apksigner" sign --ks teste.keystore --ks-pass pass:olharteste --out ../olhar-que-fala.apk $S/alinhado.apk
"$BT/apksigner" verify --print-certs ../olhar-que-fala.apk | head -1
rm -f ../olhar-que-fala.apk.idsig
ls -la ../olhar-que-fala.apk
