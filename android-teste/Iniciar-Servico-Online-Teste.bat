@echo off
chcp 65001 >nul
title Radian - servico online de TESTE
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado. Instale em https://nodejs.org
  pause
  exit /b 1
)
echo.
echo  Servico online de TESTE (nao e o de producao, custo zero).
echo  No celular, em "Servico online de teste", digite o endereco http://...:8766 mostrado abaixo.
echo.
node "..\scripts\servidor-online-teste.cjs" "pacotes-teste\sp-zona-leste.rgraph" 8766
pause
