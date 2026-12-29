plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
// O Firebase só entra quando o arquivo dele existir. Sem ele, o app checa novidades a cada 15 minutos.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")
android {
    namespace = "app.chameguinho"
    compileSdk = 35
    defaultConfig { applicationId = "app.chameguinho"; minSdk = 26; targetSdk = 34; versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt(); versionName = "2.$versionCode" }
    // Assinatura fixa: com ela, versões novas instalam por cima. A senha fica só nos segredos do GitHub (APK_SENHA).
    val senha = System.getenv("APK_SENHA").orEmpty(); val chave = rootProject.file("chave.p12")
    signingConfigs { if (senha.isNotEmpty() && chave.exists()) create("nossa") { storeFile = chave; storeType = "PKCS12"; storePassword = senha; keyAlias = "chameguinho"; keyPassword = senha } }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.findByName("nossa") ?: signingConfigs.getByName("debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
}
