import { Link, Outlet } from 'react-router-dom'
import { Container } from 'react-bootstrap'
import Logo from '../../components/Logo.jsx'

// Marco del portal público: no exige sesión.
export default function PortalLayout() {
  return (
    <div className="d-flex flex-column min-vh-100 bg-white">
      <header className="portal-cabecera py-2">
        <Container className="d-flex align-items-center justify-content-between gap-3">
          <Link to="/empleos" className="d-flex align-items-center gap-2 text-decoration-none">
            <Logo alto={36} />
            <span className="fw-semibold">Trabaja en AquaChile</span>
          </Link>
          <Link to="/login" className="small">Acceso interno</Link>
        </Container>
      </header>
      <main className="flex-grow-1">
        <Outlet />
      </main>
      <footer className="border-top py-3 small text-secondary">
        <Container>
          AquaChile · Reclutamiento y Selección. Tus datos se usan solo para este proceso de selección.
        </Container>
      </footer>
    </div>
  )
}
