plugins {
    alias(libs.plugins.android.application)
}

// ====== VARIANTE EXPERIMENTAL "Radian Teste" ======
// Cópia isolada do app de produção (com.pacoteemato.app). Identificador próprio, assinatura de DEPURAÇÃO (chave debug do Android SDK),
// sem google-services (Firebase/Play Billing nativos ficam inertes), conteúdo web empacotado (assets/www) — não abre o site.
android {
    namespace = "com.pacoteemato.app"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.pacoteemato.app.radianteste"
        minSdk = 24
        targetSdk = 36
        versionCode = 31
        versionName = "0.9.22-radian-teste"
        buildConfigField("boolean", "RADIAN_TESTE", "true")
        buildConfigField("boolean", "BILLING_DIAGNOSTICO_INTERNO", "false")
        manifestPlaceholders["appLabel"] = "@string/app_name"
        // Variante "Radian Bipagem" (RADIAN_SO_BIPAGEM=1): só a bipagem, instala ao lado do app completo de teste.
        if (System.getenv("RADIAN_SO_BIPAGEM") == "1") { applicationId = "com.pacoteemato.app.bipagem"; versionName = "0.1-bipagem"; manifestPlaceholders["appLabel"] = "Radian" }
        // Versão da LOJA (RADIAN_PRODUCAO=1): ATUALIZA o app RADIAN já publicado na Play (mesmo applicationId, versionCode maior que 12). Sai SEM assinatura: assina-se no PC do dono.
        if (System.getenv("RADIAN_PRODUCAO") == "1") { applicationId = "com.pacoteemato.app"; versionCode = 35; versionName = "2.0.22" }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug { isDebuggable = true; isMinifyEnabled = false }
        release { // assinado com a chave de DEBUG de propósito: nunca usar a chave de produção aqui
            val producao = System.getenv("RADIAN_PRODUCAO") == "1"
            // Loja: sem assinatura aqui (a chave de produção só existe no PC do dono) e sem minificação (as pontes JS/Kotlin quebrariam).
            if (!producao) signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = true; isShrinkResources = false // R8: tira o código de biblioteca que não é usado (regras em proguard-rules.pro)
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_11; targetCompatibility = JavaVersion.VERSION_11 }
    androidResources { noCompress += listOf("rgeo2", "rgraph", "bin") }
}

// Monta assets/www a partir do app web do repositório (+ bibliotecas locais para funcionar offline).
val montarWww by tasks.registering(Exec::class) {
    val repo = rootDir.parentFile
    workingDir = repo
    commandLine("node", "scripts/montar-www-android.cjs", "$projectDir/src/main/assets/www", "${rootDir}/vendor-cache")
}
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }.configureEach { dependsOn(montarWww) }
tasks.matching { it.name.startsWith("lintVital") || it.name.startsWith("lintAnalyze") }.configureEach { dependsOn(montarWww) }

dependencies {
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.androidx.core.ktx)
    implementation(libs.material)
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.webkit:webkit:1.12.1")
    // Leitor nativo de códigos: CameraX + ZXing (ambos Apache-2.0, gratuitos, funcionam offline)
    implementation("androidx.camera:camera-core:1.4.2")
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.camera:camera-view:1.4.2")
    implementation("com.google.zxing:core:3.5.3")
    // Mantidos só para o código herdado compilar; sem google-services ficam inertes nesta variante.
    implementation("com.android.billingclient:billing:9.1.0")
    implementation("com.google.android.play:integrity:1.4.0") // prova de app original/aparelho genuíno (teste grátis uma vez só)
    implementation(platform("com.google.firebase:firebase-bom:34.19.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    testImplementation(libs.junit)
}
