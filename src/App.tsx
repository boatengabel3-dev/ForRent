import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { PublicLayout, ProtectedRoute, RequireAuth } from './components/Layout'
import { PageSkeleton } from './components/Common'
import { MetadataManager } from './components/MetadataManager'
import { OfflineIndicator } from './components/OfflineIndicator'

const L = (f: () => Promise<any>) => lazy(f)
const Welcome = L(() => import('./pages/public/Welcome'))
const Home = L(() => import('./pages/public/Home'))
const Explore = L(() => import('./pages/public/Explore'))
const PropertyDetails = L(() => import('./pages/public/PropertyDetails'))
const Static = L(() => import('./pages/public/StaticPages'))
const Contact = L(() => import('./pages/public/Contact'))
const Login = L(() => import('./pages/public/Login'))
const Signup = L(() => import('./pages/public/Signup'))
const AuthExtra = L(() => import('./pages/public/AuthExtra'))
const PaymentCallback = L(() => import('./pages/shared/PaymentCallback'))
const Notifications = L(() => import('./pages/shared/Notifications'))
const PaymentHistory = L(() => import('./pages/shared/PaymentHistory'))
const ProfileSettings = L(() => import('./pages/shared/ProfileSettings'))
const Tenant = L(() => import('./pages/tenant/Tenant'))
const Landlord = L(() => import('./pages/landlord/Landlord'))
const AddProperty = L(() => import('./pages/landlord/AddProperty'))
const Admin = L(() => import('./pages/admin/Admin'))

const pages = (name: string) => {
  const C = Static
  return <C page={name} />
}
const X = ({ k }: { k: string }) => {
  const C = AuthExtra
  return <C mode={k} />
}

export default function App() {
  const T = Tenant
  const Ld = Landlord
  const Ad = Admin

  return (
    <>
      <MetadataManager />
      <OfflineIndicator />
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          {/* Entry & Account Authentication */}
          <Route path="/" element={<Welcome />} />
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />
          <Route path="forgot-password" element={<X k="forgot" />} />
          <Route path="reset-password" element={<X k="reset" />} />
          <Route path="auth/callback" element={<X k="callback" />} />

          {/* Pre-login informational pages */}
          <Route element={<PublicLayout />}>
            <Route path="about" element={pages('about')} />
            <Route path="privacy" element={pages('privacy')} />
            <Route path="terms" element={pages('terms')} />
          </Route>

          {/* Main Website (Account Required) */}
          <Route element={<RequireAuth />}>
            <Route path="payment/callback" element={<PaymentCallback />} />
            <Route element={<PublicLayout />}>
              <Route path="home" element={<Home />} />
              <Route path="explore" element={<Explore />} />
              <Route path="properties/:id" element={<PropertyDetails />} />
              <Route path="how-it-works" element={pages('how')} />
              <Route path="help" element={pages('help')} />
              <Route path="faq" element={pages('faq')} />
              <Route path="contact" element={<Contact />} />
            </Route>
          </Route>

          <Route path="tenant" element={<ProtectedRoute role="tenant" />}>
            <Route index element={<T page="dashboard" />} />
            <Route path="find" element={<Explore embedded />} />
            <Route path="saved" element={<T page="saved" />} />
            <Route path="subscription" element={<T page="subscription" />} />
            <Route path="payments" element={<PaymentHistory />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<ProfileSettings />} />
          </Route>

          <Route path="landlord" element={<ProtectedRoute role="landlord" />}>
            <Route index element={<Ld page="dashboard" />} />
            <Route path="properties" element={<Ld page="properties" />} />
            <Route path="properties/new" element={<AddProperty />} />
            <Route path="properties/:id/edit" element={<AddProperty />} />
            <Route path="analytics" element={<Ld page="analytics" />} />
            <Route path="inquiries" element={<Ld page="inquiries" />} />
            <Route path="payments" element={<PaymentHistory />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<ProfileSettings />} />
          </Route>

          <Route path="admin" element={<ProtectedRoute role="admin" />}>
            <Route index element={<Ad page="overview" />} />
            <Route path="users" element={<Ad page="users" />} />
            <Route path="tenants" element={<Ad page="tenants" />} />
            <Route path="landlords" element={<Ad page="landlords" />} />
            <Route path="properties" element={<Ad page="properties" />} />
            <Route path="approvals" element={<Ad page="approvals" />} />
            <Route path="payments" element={<Ad page="payments" />} />
            <Route path="revenue" element={<Ad page="revenue" />} />
            <Route path="reports" element={<Ad page="reports" />} />
            <Route path="announcements" element={<Ad page="announcements" />} />
            <Route path="content" element={<Ad page="content" />} />
            <Route path="settings" element={<Ad page="settings" />} />
            <Route path="audit" element={<Ad page="audit" />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
