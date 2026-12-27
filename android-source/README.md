# FocusIQ 2 Android source

The companion app is already built as FocusIQ-Connect.apk. For your own rebuild, open this directory in Android Studio. Use JDK 17, Android SDK 35 and the Gradle wrapper. On Windows, from this directory run the following.

~~~powershell
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleDebug
~~~

The output is app/build/outputs/apk/debug/app-debug.apk. The source uses Kotlin, UsageStatsManager, Android foreground services, JobScheduler and ZXing Core 3.5.3. No Firebase SDK or private API key is needed on the device. Web authentication and device permissions are intentionally separate.

The supplied APK was compiled with Kotlin and Android SDK tools and signed with the college demo certificate. The signing key is not in this archive. Use your own persistent release key before a long-term rollout. Android requires the same signing identity for in-place updates. A differently signed build requires disconnecting and uninstalling the previous copy.

The phone sends cumulative durations for today in India time. The service polls usage events during a user-started live session. Ending live sync does not cancel the separately selected background job. Disconnect stops both. If phone-side disconnect happens offline, also revoke the credential from the dashboard. Android battery controls may delay background jobs. The camera scanner decodes QR frames locally. Check the displayed destination against your own website before confirming.

ZXing Core, Kotlin standard library and Gradle wrapper are distributed under Apache License 2.0. See LICENSE-APACHE.txt. ZXing contributors • https://github.com/zxing/zxing • JetBrains • https://github.com/JetBrains/kotlin • Gradle • https://github.com/gradle/gradle
