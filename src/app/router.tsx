import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import {
  Bell,
  Clock,
  FileText,
  IndianRupee,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  ProtectedRoute,
  PublicOnlyRoute,
  RoleRedirectIndex,
} from '@/features/auth/ProtectedRoute'
import { SignInPage } from '@/pages/public/SignInPage'
import { AccessDeniedPage } from '@/pages/public/AccessDeniedPage'
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage'
import { StudentCataloguePage } from '@/pages/student/StudentCataloguePage'
import { StudentBookDetailPage } from '@/pages/student/StudentBookDetailPage'
import { StudentLoansPage } from '@/pages/student/StudentLoansPage'
import { LibrarianDashboardPage } from '@/pages/librarian/LibrarianDashboardPage'
import { LibrarianCataloguePage } from '@/pages/librarian/LibrarianCataloguePage'
import { LibrarianBookDetailPage } from '@/pages/librarian/LibrarianBookDetailPage'
import { LibrarianCirculationPage } from '@/pages/librarian/LibrarianCirculationPage'
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage'
import { ShelvesDirectoryPage } from '@/pages/shared/ShelvesDirectoryPage'
import { LibraryPolicyPage } from '@/pages/admin/LibraryPolicyPage'
import { PhaseModulePage } from '@/pages/shared/PhaseModulePage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RoleRedirectIndex />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="/sign-in" element={<SignInPage />} />
        </Route>

        <Route path="/access-denied" element={<AccessDeniedPage />} />

        {/* Student Portal */}
        <Route element={<ProtectedRoute allowedRoles={['student']} />}>
          <Route path="/student" element={<StudentDashboardPage />} />
          <Route path="/student/catalogue" element={<StudentCataloguePage />} />
          <Route path="/student/books/:id" element={<StudentBookDetailPage />} />
          <Route path="/student/loans" element={<StudentLoansPage />} />
          <Route
            path="/student/reservations"
            element={
              <PhaseModulePage
                title="My Queue"
                description="FIFO reservation queue positions and ready-for-pickup holds."
                table="reservations"
                icon={Clock}
                phaseLabel="Phase 3"
              />
            }
          />
          <Route
            path="/student/digital"
            element={
              <PhaseModulePage
                title="Digital Library"
                description="Authorized PDFs and external open-access learning materials."
                table="digital_resources"
                icon={FileText}
                phaseLabel="Phase 4"
              />
            }
          />
          <Route
            path="/student/notifications"
            element={
              <PhaseModulePage
                title="Notifications"
                description="Loan confirmations, hold pickup deadlines, and library alerts."
                table="notifications"
                icon={Bell}
                phaseLabel="Phase 3"
              />
            }
          />
        </Route>

        {/* Librarian Portal */}
        <Route element={<ProtectedRoute allowedRoles={['librarian']} />}>
          <Route path="/librarian" element={<LibrarianDashboardPage />} />
          <Route
            path="/librarian/catalogue"
            element={<LibrarianCataloguePage />}
          />
          <Route
            path="/librarian/books/:id"
            element={<LibrarianBookDetailPage />}
          />
          <Route
            path="/librarian/circulation"
            element={<LibrarianCirculationPage />}
          />
          <Route
            path="/librarian/reservations"
            element={
              <PhaseModulePage
                title="Reservation Queue"
                description="Manage active hold queues, pickup windows, and hold expiry."
                table="reservations"
                icon={Clock}
                phaseLabel="Phase 3"
              />
            }
          />
          <Route
            path="/librarian/shelves"
            element={<ShelvesDirectoryPage />}
          />
          <Route
            path="/librarian/fines"
            element={
              <PhaseModulePage
                title="Fines"
                description="Review overdue assessments, offline settlements, and audited waivers."
                table="fines"
                icon={IndianRupee}
                phaseLabel="Phase 3"
              />
            }
          />
        </Route>

        {/* Administrator Portal */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route
            path="/admin/users"
            element={
              <PhaseModulePage
                title="Member Directory"
                description="Manage student, librarian, and administrator accounts and statuses."
                table="profiles"
                icon={Users}
                phaseLabel="Phase 6"
              />
            }
          />
          <Route
            path="/admin/locations"
            element={<ShelvesDirectoryPage showDepartments />}
          />
          <Route path="/admin/settings" element={<LibraryPolicyPage />} />
          <Route
            path="/admin/audit-logs"
            element={
              <PhaseModulePage
                title="Audit Trail"
                description="Append-only record of staff circulation, inventory, and policy actions."
                table="audit_logs"
                icon={ShieldCheck}
                phaseLabel="Phase 6"
              />
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
