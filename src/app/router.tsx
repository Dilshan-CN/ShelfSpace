import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import {
  ProtectedRoute,
  PublicOnlyRoute,
} from '@/features/auth/ProtectedRoute'
import { LandingPage } from '@/pages/public/LandingPage'
import { SignInPage } from '@/pages/public/SignInPage'
import { ResetPasswordPage } from '@/pages/public/ResetPasswordPage'
import { AccessDeniedPage } from '@/pages/public/AccessDeniedPage'
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage'
import { StudentCataloguePage } from '@/pages/student/StudentCataloguePage'
import { StudentBookDetailPage } from '@/pages/student/StudentBookDetailPage'
import { StudentLoansPage } from '@/pages/student/StudentLoansPage'
import { StudentReservationsPage } from '@/pages/student/StudentReservationsPage'
import { StudentFinesPage } from '@/pages/student/StudentFinesPage'
import { StudentDigitalLibraryPage } from '@/pages/student/StudentDigitalLibraryPage'
import { StudentResearchPage } from '@/pages/student/StudentResearchPage'
import { StudentRecommendationsPage } from '@/pages/student/StudentRecommendationsPage'
import { StudentSeatsPage } from '@/pages/student/StudentSeatsPage'
import { LibrarianDashboardPage } from '@/pages/librarian/LibrarianDashboardPage'
import { LibrarianCataloguePage } from '@/pages/librarian/LibrarianCataloguePage'
import { LibrarianBookDetailPage } from '@/pages/librarian/LibrarianBookDetailPage'
import { LibrarianCirculationPage } from '@/pages/librarian/LibrarianCirculationPage'
import { LibrarianReservationsPage } from '@/pages/librarian/LibrarianReservationsPage'
import { LibrarianFinesPage } from '@/pages/librarian/LibrarianFinesPage'
import { LibrarianDigitalLibraryPage } from '@/pages/librarian/LibrarianDigitalLibraryPage'
import { LibrarianAnalyticsPage } from '@/pages/librarian/LibrarianAnalyticsPage'
import { LibrarianSeatsPage } from '@/pages/librarian/LibrarianSeatsPage'
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { AdminLocationsPage } from '@/pages/admin/AdminLocationsPage'
import { LibraryPolicyPage } from '@/pages/admin/LibraryPolicyPage'
import { ShelvesDirectoryPage } from '@/pages/shared/ShelvesDirectoryPage'
import { NotificationsPage } from '@/pages/shared/NotificationsPage'
import { AuditLogsPage } from '@/pages/shared/AuditLogsPage'
import { FolioPage } from '@/pages/shared/FolioPage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="/sign-in" element={<SignInPage />} />
        </Route>

        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/access-denied" element={<AccessDeniedPage />} />

        {/* Student Portal */}
        <Route element={<ProtectedRoute allowedRoles={['student']} />}>
          <Route path="/student" element={<StudentDashboardPage />} />
          <Route path="/student/folio" element={<FolioPage />} />
          <Route path="/student/catalogue" element={<StudentCataloguePage />} />
          <Route path="/student/books/:id" element={<StudentBookDetailPage />} />
          <Route path="/student/loans" element={<StudentLoansPage />} />
          <Route
            path="/student/reservations"
            element={<StudentReservationsPage />}
          />
          <Route path="/student/fines" element={<StudentFinesPage />} />
          <Route
            path="/student/digital"
            element={<StudentDigitalLibraryPage />}
          />
          <Route
            path="/student/research"
            element={<StudentResearchPage />}
          />
          <Route
            path="/student/recommendations"
            element={<StudentRecommendationsPage />}
          />
          <Route path="/student/seats" element={<StudentSeatsPage />} />
          <Route
            path="/student/notifications"
            element={<NotificationsPage />}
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
            element={<LibrarianReservationsPage />}
          />
          <Route path="/librarian/shelves" element={<ShelvesDirectoryPage />} />
          <Route path="/librarian/fines" element={<LibrarianFinesPage />} />
          <Route
            path="/librarian/digital"
            element={<LibrarianDigitalLibraryPage />}
          />
          <Route path="/librarian/seats" element={<LibrarianSeatsPage />} />
          <Route
            path="/librarian/audit"
            element={<AuditLogsPage />}
          />
          <Route
            path="/librarian/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        {/* Analytics and Folio AI shared by Librarian and Admin */}
        <Route
          element={<ProtectedRoute allowedRoles={['librarian', 'admin']} />}
        >
          <Route path="/librarian/folio" element={<FolioPage />} />
          <Route
            path="/librarian/analytics"
            element={<LibrarianAnalyticsPage />}
          />
        </Route>

        {/* Administrator Portal */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/locations" element={<AdminLocationsPage />} />
          <Route path="/admin/settings" element={<LibraryPolicyPage />} />
          <Route
            path="/admin/analytics"
            element={<LibrarianAnalyticsPage />}
          />
          <Route path="/admin/audit" element={<AuditLogsPage />} />
          <Route
            path="/admin/audit-logs"
            element={<Navigate to="/admin/audit" replace />}
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
