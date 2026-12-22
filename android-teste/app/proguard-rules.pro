# Versão da loja compactada (R8). O código do Radian fica INTEIRO e com os nomes originais: a tela (JavaScript) chama
# as funções Kotlin pelo nome, e o R8 não enxerga essas chamadas. Só as bibliotecas são reduzidas.
-keep class com.pacoteemato.app.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
# login com Google (Credential Manager) carrega o provedor pelo nome
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
