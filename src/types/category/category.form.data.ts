export interface CategoryFormData {
    id?: number;
    name: string;
    description: string | null;
    parent_id: number | null;
    seo_title: string;
    seo_description: string;
    product_ids: number[] | null;

    show_in_catalog_menu: boolean;
    show_as_home_banner: boolean;
    is_new_product: boolean;
    is_coming_soon: boolean;
    menu_order: number | null;
    home_banner_order: number | null;

    banner_image_desktop: File | null | string;
    banner_image_mobile: File | null | string;

    remove_banner_image_desktop?: boolean;
    remove_banner_image_mobile?: boolean;
}


export const initialCategoryFormData: CategoryFormData = {
    name: '',
    description: null,
    parent_id: null,
    seo_title: '',
    seo_description: '',
    product_ids: [],

    show_in_catalog_menu: false,
    show_as_home_banner: false,
    is_new_product: false,
    is_coming_soon: false,
    menu_order: null,
    home_banner_order: null,

    banner_image_desktop: null,
    banner_image_mobile: null,
}
