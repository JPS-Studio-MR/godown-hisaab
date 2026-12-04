@echo off
title Godown Inventory App (Maal Hisaab)
cd /d "%~dp0"
echo Starting Godown Inventory App...
start "" http://localhost:3456
node server.js
pause
