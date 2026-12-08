from django.contrib.auth import views as auth_views
from django.contrib.auth.decorators import login_not_required
from django.urls import path

from . import views
from .forms import LoginForm

urlpatterns = [
    path(
        "login/",
        login_not_required(
            auth_views.LoginView.as_view(authentication_form=LoginForm, redirect_authenticated_user=True)
        ),
        name="login",
    ),
    path("logout/", auth_views.LogoutView.as_view(), name="logout"),
    path("registro/", views.register, name="register"),
    path("cuenta/", views.account, name="account"),
    path("", views.dashboard, name="dashboard"),
    path("clientes/", views.client_list, name="client_list"),
    path("clientes/nuevo/", views.client_form, name="client_create"),
    path("clientes/<int:pk>/", views.client_detail, name="client_detail"),
    path("clientes/<int:pk>/editar/", views.client_form, name="client_edit"),
    path("clientes/<int:pk>/eliminar/", views.client_delete, name="client_delete"),
    path("proyectos/", views.project_list, name="project_list"),
    path("proyectos/nuevo/", views.project_form, name="project_create"),
    path("proyectos/<int:pk>/", views.project_detail, name="project_detail"),
    path("proyectos/<int:pk>/editar/", views.project_form, name="project_edit"),
    path("proyectos/<int:pk>/eliminar/", views.project_delete, name="project_delete"),
    path("proyectos/<int:project_pk>/pagos/nuevo/", views.payment_add, name="payment_add"),
    path("pagos/", views.payment_list, name="payment_list"),
    path("pagos/<int:pk>/cobrar/", views.payment_collect, name="payment_collect"),
    path("pagos/<int:pk>/eliminar/", views.payment_delete, name="payment_delete"),
]
