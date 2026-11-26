import { Component, OnInit, ChangeDetectorRef, ElementRef, ViewChild, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Customer } from '../../interfaces/customer.interface';
import { CustomerService } from '../../services/customer.service';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Notification } from '../../interfaces/notification.interface';
import { TagService } from '../../services/tag.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-customer-list',

  standalone: true,

  imports: [
    CommonModule,
    FormsModule,
    RouterLink
  ],

  templateUrl:
    './customers.component.html',

  styleUrls: [
    './customers.component.scss'
  ]
})
export class CustomerListComponent
implements OnInit {

  customers: Customer[] = [];

  search = '';

  selectedStatus = 'all';

  showNotifications = false;
  
  unreadNotifications = 0;
  
  notifications: Notification[] = [];

  // Menú de acciones por cliente
  activeMenuCustomerId: number | null = null;

  // Modal de etiquetas
  showTagsModal = false;
  selectedCustomer: Customer | null = null;
  availableTags: any[] = [];
  customerTags: number[] = [];
  savingTags = false;
  tagsError = '';
  
  showProfileModal = false;

  editProfileMode = false;
  changePasswordMode = false;

  profileForm = {
    name: '',
    email: ''
  };

  profileLoading = false;
  profileMessage = '';
  profileError = '';

  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  };

  passwordLoading = false;
  passwordMessage = '';
  passwordError = '';

  currentUser: {
    id: number;
    name: string;
    email: string;
    subscription: 'free' | 'pro' | 'business';
  } = {
    id: 0,
    name: '',
    email: '',
    subscription: 'free'
  };

  // Información de suscripción
  subscriptionPlan = 'free';
  subscriptionStatus = 'inactive';
  customersLimit = 10;
  customersUsed = 0;
  renewalDate: string | null = null;
  subscriptionLoading = false;

  @ViewChild('notificationsContainer')
  notificationsContainer!: ElementRef;

  constructor(
    private customerService: CustomerService,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private tagService: TagService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
    .subscribe(user => {
      if (user) {
        this.currentUser = user;
      }
    });
    this.loadNotifications();
    this.loadCustomers();
  }

  loadCustomers(): void {

    this.customerService
      .getCustomers(
        this.search,
        this.selectedStatus
      )
      .subscribe({

        next: (res) => {

          this.customers = res;
          this.cdr.detectChanges();
        }

      });

  }

  getStatusLabel(status: string): string {

    const labels: Record<string, string> = {

      new: 'Nuevo',

      in_conversation: 'En conversación',

      won: 'Vendido',

      lost: 'Perdido',

      closed: 'Cerrado'

    };

    return labels[status] || status;

  }
  
  showLogoutModal = false;

  openLogoutModal(): void {
    this.showLogoutModal = true;
    this.disableScroll();
  }

  closeLogoutModal(): void {
    this.showLogoutModal = false;
    this.enableScroll();
  }

  confirmLogout(): void {
    this.enableScroll();
    this.closeLogoutModal();

    this.authService.logout();

    this.router.navigate([
      '/login'
    ]);

  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    // Cerrar menú de acciones si se hace clic afuera
    if (!target.closest('.customer-actions')) {
      this.activeMenuCustomerId = null;
    }

    // Cerrar notificaciones si se hace clic afuera
    if (
      this.showNotifications &&
      !this.notificationsContainer?.nativeElement.contains(target)
    ) {
      this.showNotifications = false;
    }

    this.cdr.detectChanges();
  }

  //NOTIFICACIONES Y USUARIO
  toggleNotifications(): void {
    this.showNotifications =
      !this.showNotifications;
  }

  openProfileModal(): void {
    this.profileLoading = true;
    this.profileError = '';
    this.profileMessage = '';

    this.authService.getMe().subscribe({
      next: (user) => {
        this.currentUser = user;

        this.profileForm = {
          name: user.name,
          email: user.email
        };

        this.editProfileMode = false;
        this.changePasswordMode = false;

        this.loadCurrentSubscription();
        this.loadCustomersUsage();

        this.profileLoading = false;
        this.showProfileModal = true;
        this.disableScroll();

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.profileLoading = false;
        this.profileError =
          err?.error?.message ||
          'No se pudieron cargar los datos del perfil.';

        this.showProfileModal = true;
        this.disableScroll();

        this.cdr.detectChanges();
      }
    });
  }

  closeProfileModal(): void {
    this.showProfileModal = false;
    this.editProfileMode = false;
    this.changePasswordMode = false;
    this.enableScroll();
  }

  startEditProfile(): void {
    this.profileForm = {
      name: this.currentUser.name,
      email: this.currentUser.email
    };

    this.editProfileMode = true;
    this.profileMessage = '';
    this.profileError = '';
  }

  cancelEditProfile(): void {
    this.profileForm = {
      name: this.currentUser.name,
      email: this.currentUser.email
    };

    this.editProfileMode = false;
    this.profileMessage = '';
    this.profileError = '';
  }

  saveProfile(): void {
    const name = this.profileForm.name.trim();

    if (name.length < 2) {
      this.profileError = 'El nombre debe tener al menos 2 caracteres.';
      this.profileMessage = '';
      return;
    }

    if (name.length > 100) {
      this.profileError = 'El nombre no puede superar los 100 caracteres.';
      this.profileMessage = '';
      return;
    }

    this.profileLoading = true;
    this.profileError = '';
    this.profileMessage = '';

    this.authService.updateProfile(name).subscribe({
      next: (user) => {
        this.currentUser = user;

        this.profileForm = {
          name: user.name,
          email: user.email
        };

        this.editProfileMode = false;
        this.profileLoading = false;
        this.profileMessage = 'Perfil actualizado correctamente.';

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.profileLoading = false;
        this.profileError =
          err?.error?.error ||
          err?.error?.message ||
          'No se pudo actualizar el perfil.';

        this.cdr.detectChanges();
      }
    });
  }

  openChangePassword(): void {
    this.changePasswordMode = true;

    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };

    this.passwordMessage = '';
    this.passwordError = '';
  }

  cancelChangePassword(): void {
    this.changePasswordMode = false;

    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };

    this.passwordMessage = '';
    this.passwordError = '';
  }

  savePassword(): void {
    const currentPassword = this.passwordForm.currentPassword.trim();
    const newPassword = this.passwordForm.newPassword.trim();
    const confirmPassword = this.passwordForm.confirmPassword.trim();

    this.passwordError = '';
    this.passwordMessage = '';

    if (!currentPassword) {
      this.passwordError = 'Ingresá tu contraseña actual.';
      return;
    }

    if (newPassword.length < 6) {
      this.passwordError =
        'La nueva contraseña debe tener al menos 6 caracteres.';
      return;
    }

    if (newPassword !== confirmPassword) {
      this.passwordError = 'Las contraseñas nuevas no coinciden.';
      return;
    }

    if (currentPassword === newPassword) {
      this.passwordError =
        'La nueva contraseña debe ser diferente a la actual.';
      return;
    }

    this.passwordLoading = true;

    this.authService.changePassword(
      currentPassword,
      newPassword
    ).subscribe({
      next: () => {
        this.passwordLoading = false;
        this.passwordMessage =
          'Contraseña actualizada correctamente.';

        this.passwordForm = {
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        };

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.passwordLoading = false;
        this.passwordError =
          err?.error?.message ||
          'No se pudo cambiar la contraseña.';

        this.cdr.detectChanges();
      }
    });
  }

  loadCurrentSubscription(): void {
    this.subscriptionLoading = true;

    this.http.get<any>(
      `${environment.apiUrl}/subscriptions/current`,
      {
        headers: {
          Authorization: `Bearer ${this.authService.getToken() || ''}`
        }
      }
    ).subscribe({
      next: (response) => {
        this.subscriptionPlan = response.plan || 'free';
        this.subscriptionStatus = response.status || 'inactive';
        this.customersLimit = Number(response.customersLimit) || 10;
        this.renewalDate = response.renewalDate || null;

        this.subscriptionLoading = false;
        this.cdr.detectChanges();
      },

      error: () => {
        this.subscriptionLoading = false;
        this.subscriptionPlan = this.currentUser.subscription || 'free';
        this.customersLimit = 10;
        this.cdr.detectChanges();
      }
    });
  }

  loadCustomersUsage(): void {
    this.http.get<any[]>(
      `${environment.apiUrl}/customers/pipeline`,
      {
        headers: {
          Authorization: `Bearer ${this.authService.getToken() || ''}`
        }
      }
    ).subscribe({
      next: (customers) => {
        this.customersUsed = customers.length;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar uso de clientes:', err);
      }
    });
  }

  goToPricing(): void {
    this.enableScroll();
    this.router.navigate(['/pricing']);
  }

  get subscriptionPlanName(): string {
    switch (this.subscriptionPlan) {
      case 'pro':
        return 'Pro';
      case 'business':
        return 'Business';
      default:
        return 'Gratis';
    }
  }

  get subscriptionStatusName(): string {
    switch (this.subscriptionStatus) {
      case 'active':
        return 'Activa';
      case 'cancelled':
        return 'Cancelada';
      case 'past_due':
        return 'Pago pendiente';
      case 'inactive':
        return 'Sin suscripción';
      default:
        return this.subscriptionStatus;
    }
  }

  get customersUsagePercentage(): number {
    if (this.customersLimit <= 0) {
      return 0;
    }

    return Math.min(
      100,
      Math.round((this.customersUsed / this.customersLimit) * 100)
    );
  }

  get formattedRenewalDate(): string {
    if (!this.renewalDate) {
      return '';
    }

    const date = new Date(this.renewalDate);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }
  get userInitials(): string {
    return this.currentUser.name
      ?.split(' ')
      .map(x => x[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  }

  loadNotifications(): void {
    this.notificationService
      .getNotifications()
      .subscribe({
        next: (notifications: Notification[]) => {
          this.notifications = notifications;
          this.unreadNotifications =
            notifications.filter(
              notification => !notification.is_read
            ).length;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error(err);
        }
      });
  }

  markAllNotificationsRead(): void {
    this.notificationService
      .markAllAsRead()
      .subscribe({
        next: () => {
          this.notifications =
            this.notifications.map(
              notification => ({
                ...notification,
                is_read: true
              })
            );
          this.unreadNotifications = 0;
          this.cdr.detectChanges();
        }
      });
  }

  markNotificationRead(
  notification: Notification
): void {

  if (notification.is_read) {
    return;
  }

  this.notificationService
      .markAsRead(notification.id)
      .subscribe({

        next: () => {

          notification.is_read = true;

          this.unreadNotifications =
            this.notifications.filter(
              n => !n.is_read
            ).length;

          this.cdr.detectChanges();

        },

        error: err => {
          console.error(err);
        }

      });

  }

  openNotification(
    notification: Notification
  ): void {

    this.markNotificationRead(
      notification
    );
    if (
      notification.type === 'message'
      &&
      notification.reference_id
    ) {

      this.router.navigate([
        '/conversations',
        notification.reference_id
      ]);
    }
  }

  private disableScroll(): void {
    document.body.style.overflow = 'hidden';
  }

  private enableScroll(): void {
    document.body.style.overflow = 'auto';
  }

  // ======================================
  // MENÚ DE ACCIONES DE CADA CLIENTE
  // ======================================

  toggleCustomerMenu(customerId: number, event: MouseEvent): void {
    event.stopPropagation();

    this.activeMenuCustomerId =
      this.activeMenuCustomerId === customerId
        ? null
        : customerId;
  }

  // ======================================
  // CAMBIAR ESTADO DEL CLIENTE
  // ======================================

  changeCustomerStatus(
    customer: Customer,
    status: Customer['status']
  ): void {
    this.customerService.updateStatus(customer.id, status).subscribe({
      next: (updatedCustomer) => {
        customer.status = updatedCustomer.status;

        this.activeMenuCustomerId = null;

        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cambiar el estado:', err);
      }
    });
  }

  // ======================================
  // ABRIR MODAL DE ETIQUETAS
  // ======================================

  openCustomerTags(customer: Customer): void {
    this.selectedCustomer = customer;
    this.activeMenuCustomerId = null;

    this.showTagsModal = true;
    this.tagsError = '';
    this.customerTags = [];

    this.tagService.getAll().subscribe({
      next: (response: any) => {
        this.availableTags = (response?.data ?? response ?? []).map(
          (tag: any) => ({
            ...tag,
            id: Number(tag.id)
          })
        );

        this.customerService.getCustomerTags(customer.id).subscribe({
          next: (tags: any[]) => {
            this.customerTags = tags.map(
              (tag: any) => Number(tag.id ?? tag.tagId)
            );

            this.cdr.detectChanges();
          },
          error: (err) => {
            console.error('Error al cargar etiquetas del cliente:', err);
            this.tagsError = 'No se pudieron cargar las etiquetas del cliente.';
            this.cdr.detectChanges();
          }
        });
      },
      error: (err) => {
        console.error('Error al cargar etiquetas:', err);
        this.tagsError = 'No se pudieron cargar las etiquetas disponibles.';
        this.cdr.detectChanges();
      }
    });
  }

  // ======================================
  // MARCAR / DESMARCAR ETIQUETAS
  // ======================================

  toggleCustomerTag(tagId: number): void {
    const id = Number(tagId);

    if (this.customerTags.includes(id)) {
      this.customerTags = this.customerTags.filter(
        currentId => currentId !== id
      );
    } else {
      this.customerTags = [...this.customerTags, id];
    }
  }

  // ======================================
  // GUARDAR ETIQUETAS
  // ======================================

  saveCustomerTags(): void {
    if (!this.selectedCustomer || this.savingTags) {
      return;
    }

    this.savingTags = true;
    this.tagsError = '';

    this.customerService.updateTags(
      this.selectedCustomer.id,
      this.customerTags.map(String)
    ).subscribe({
      next: () => {
        this.savingTags = false;
        this.showTagsModal = false;
        this.selectedCustomer = null;

        // Recargar para actualizar los datos de la tabla
        this.loadCustomers();

        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al guardar etiquetas:', err);

        this.savingTags = false;
        this.tagsError =
          err.error?.message ||
          err.error?.error ||
          'No se pudieron guardar las etiquetas.';

        this.cdr.detectChanges();
      }
    });
  }

  closeCustomerTagsModal(): void {
    if (this.savingTags) {
      return;
    }

    this.showTagsModal = false;
    this.selectedCustomer = null;
    this.customerTags = [];
    this.tagsError = '';
  }
}