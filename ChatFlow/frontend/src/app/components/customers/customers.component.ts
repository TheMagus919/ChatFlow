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
  
  showProfileModal = false;
  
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

  currentUser: {
      name: string;
      email: string;
    } = {
      name: '',
      email: ''
    };
  
  @ViewChild('notificationsContainer')
  notificationsContainer!: ElementRef;

  constructor(
    private customerService: CustomerService,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private tagService: TagService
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
    this.showProfileModal = true;
    this.disableScroll();
  }

  closeProfileModal(): void {
    this.showProfileModal = false;
    this.enableScroll();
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