import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import LoginPage from '../pages/auth/LoginPage'
import RegisterPage from '../pages/auth/RegisterPage'
import ProtectedRoute from '../components/auth/ProtectedRoute'
import TeacherRoute from '../components/auth/TeacherRoute'

import DashboardPage from '../pages/DashboardPage'
import TeacherPage from '../pages/TeacherPage'
import CoursePage from '../pages/CoursePage'
import LessonPage from '../pages/LessonPage'
import MarkdownTestPage from '../pages/MarkdownTestPage'
import StudentCoursePage from '../pages/StudentCoursePage'
import ProfilePage from '../pages/ProfilePage'
import CourseSyllabusPage from '../pages/CourseSyllabusPage'
import AnalyticsPage from '../pages/AnalyticsPage'
import ModerationPage from '../pages/ModerationPage'
import HelpPage from '../pages/HelpPage'

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/courses" element={<DashboardPage showCourses />} />
                <Route path="/courses/:id" element={<CourseSyllabusPage />} />
                <Route path="/help" element={<HelpPage />} />

                <Route element={<ProtectedRoute />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/moderation" element={<ModerationPage />} />
                    <Route path="/learn/courses/:id" element={<StudentCoursePage />} />
                    <Route element={<TeacherRoute />}>
                        <Route path="/teacher" element={<TeacherPage />} />
                        <Route path="/teacher/analytics" element={<AnalyticsPage />} />

                        <Route path="/teacher/courses/:id" element={<CoursePage />} />

                        <Route
                            path="/teacher/courses/:id/modules/:moduleId/lessons/:lessonId"
                            element={<LessonPage />}
                        />
                    </Route>
                    <Route path="/markdown-test" element={<MarkdownTestPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
        </BrowserRouter>
    )
}

export default App
