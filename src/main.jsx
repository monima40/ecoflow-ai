import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter,Routes,Route} from 'react-router-dom';
import Recovery from './pages/Recovery';
import App from './App.jsx';import Login from './pages/Login.jsx';import RequireAuth from './components/RequireAuth.jsx';import {AppProvider} from './store.jsx';import {AuthProvider} from './auth/AuthContext.jsx';import './index.css';
createRoot(document.getElementById('root')).render(
 <BrowserRouter>
  <AuthProvider>
   <AppProvider>
    <Routes>
     <Route path="/forgot-password" element={<Recovery />} />
     <Route path="/reset-password" element={<Recovery reset />} />
     <Route path="/login" element={<Login/>}/>
     <Route path="/*" element={<RequireAuth><App/></RequireAuth>}/>
    </Routes>
   </AppProvider>
  </AuthProvider>
 </BrowserRouter>
);
