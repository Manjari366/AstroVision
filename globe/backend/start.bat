@echo off
SET PYTHON_PATH="C:\Users\rajee\AppData\Local\Programs\Python\Python314\python.exe"
SET PIP_PATH="C:\Users\rajee\AppData\Local\Programs\Python\Python314\Scripts\pip.exe"

echo Installing requirements...
%PIP_PATH% install -r requirements.txt

echo Starting FastAPI server...
%PYTHON_PATH% main.py
pause
