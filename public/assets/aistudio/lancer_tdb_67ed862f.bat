@echo off
chcp 65001 >nul
title Pilotage SMR - Groupe Runesens
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (set PY=python)
%PY% --version >nul 2>nul || (echo [ERREUR] Python introuvable : installez-le depuis python.org en cochant "Add python.exe to PATH". & pause & exit /b 1)
if not exist .venv\Scripts\python.exe (
  echo Premiere installation, patientez 2-5 minutes...
  %PY% -m venv .venv || (echo [ERREUR] creation de l'environnement & pause & exit /b 1)
  .venv\Scripts\python -m pip install --upgrade pip
  .venv\Scripts\python -m pip install -r requirements.txt || (echo [ERREUR] installation des paquets & pause & exit /b 1)
)
echo Ouverture de http://localhost:8501 ...
start "" http://localhost:8501
.venv\Scripts\python -m streamlit run app.py --server.port 8501 --server.address localhost
pause
