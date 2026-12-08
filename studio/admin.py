from django.contrib import admin

from .models import Client, Payment, Project


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("name", "contact_name", "email", "phone")
    search_fields = ("name", "contact_name", "email")


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("name", "client", "status", "currency", "budget_cents", "due_date", "owner")
    list_filter = ("status", "currency")
    search_fields = ("name", "client__name")


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("project", "amount_cents", "date", "method", "status", "created_by")
    list_filter = ("status", "method")
