@echo off
chcp 65001 >nul
title Radian - servidor local de pacotes (teste)
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado. Instale em https://nodejs.org e abra este arquivo de novo.
  pause
  exit /b 1
)
echo.
echo  RADIAN - servidor local de pacotes para o celular
echo  Celular e computador precisam estar no MESMO Wi-Fi.
echo  Se o Windows perguntar sobre o Firewall, clique em "Permitir acesso".
echo.
node "..\scripts\preparar-catalogo-teste.cjs" "pacotes-teste"
if errorlevel 1 (
  pause
  exit /b 1
)
echo.
node "..\scripts\servir-mapas-teste.cjs" "pacotes-teste" 8765
echo.
echo Servidor encerrado.
pause
