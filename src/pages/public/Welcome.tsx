import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Compass, Info, LayoutDashboard, LogIn, UserPlus } from 'lucide-react'
import { Logo, Kente } from '../../components/Common'
import { useAuth, homeFor } from '../../context/AuthContext'
import { MEDIA } from '../../lib/media'

export default function Welcome() {
  const { profile } = useAuth()

  return (
    <div className="welcome-page">
      <img
        src={MEDIA.heroResidence}
        alt="Modern residential apartments in East Legon, Accra, Ghana"
        className="welcome-bg"
        referrerPolicy="no-referrer"
      />
      <div className="welcome-bg-scrim" aria-hidden />
      <div className="welcome-accent" aria-hidden />

      <div className="welcome-overlay">
        <header className="welcome-top">
          <Logo to={profile ? '/home' : '/'} />
          <nav className="welcome-nav" aria-label="Welcome navigation">
            <Link to="/about">About Fie</Link>
            {profile ? (
              <Link to={homeFor(profile.role)}>Dashboard</Link>
            ) : (
              <>
                <Link to="/login">Sign In</Link>
                <Link to="/signup">Create Account</Link>
              </>
            )}
          </nav>
        </header>

        <motion.main
          className="welcome-center"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="welcome-kicker">Ghana Rental Marketplace</p>
          <h1 className="welcome-title">Welcome to Fie. Find a home that fits your life.</h1>
          <p className="welcome-lead">
            Discover reviewed rental homes, apartments, and family compounds across Ghana with
            transparent GH₵ pricing and direct landlord connections.
          </p>

          <div className="welcome-actions">
            {profile ? (
              <>
                <Link to="/home" className="btn btn-gold welcome-btn">
                  <Compass size={18} />
                  Open Website
                </Link>
                <Link to={homeFor(profile.role)} className="btn welcome-btn welcome-btn-outline">
                  <LayoutDashboard size={18} />
                  Dashboard
                </Link>
                <Link to="/about" className="btn welcome-btn welcome-btn-outline">
                  <Info size={18} />
                  About Fie
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-gold welcome-btn">
                  <LogIn size={18} />
                  Sign In
                </Link>
                <Link to="/signup" className="btn welcome-btn welcome-btn-outline">
                  <UserPlus size={18} />
                  Create Account
                </Link>
                <Link to="/about" className="btn welcome-btn welcome-btn-outline">
                  <Info size={18} />
                  About Fie
                </Link>
              </>
            )}
          </div>

          <p className="welcome-subnote">
            {profile ? (
              <>Signed in as {profile.full_name || profile.email}.</>
            ) : (
              <>
                An account is required to browse listings and contact landlords.{' '}
                <Link to="/signup">Sign up to get started</Link>
              </>
            )}
          </p>
        </motion.main>

        <div className="welcome-foot">
          <Kente />
        </div>
      </div>
    </div>
  )
}
