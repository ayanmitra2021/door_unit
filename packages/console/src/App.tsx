import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import Login from './pages/Login.js';
import Dashboard from './pages/Dashboard.js';

const router = createBrowserRouter([
  { path: '/', element: <Login /> },
  { path: '/dashboard', element: <Dashboard /> },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
