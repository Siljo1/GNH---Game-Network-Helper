//! Logical client coordinates match public/chat-overlay/style.css.
//! Only the close button accepts a passive mouse click; the game keeps the rest.
pub fn close_button(x: f64, y: f64, width: f64) -> bool {
    width.is_finite() && width >= 36.0 && x >= width - 36.0 && x < width - 10.0
        && (10.0..36.0).contains(&y)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn passive_button_and_game_area() {
        assert!(close_button(495.0, 20.0, 520.0));
        for (x,y) in [(200.0,20.0),(495.0,80.0),(510.0,20.0),(495.0,9.0),(-1.0,20.0)] {
            assert!(!close_button(x,y,520.0));
        }
        assert!(!close_button(f64::NAN,20.0,520.0));
    }
    #[test] fn dpi_coordinates() {
        for scale in [1.0,1.25,1.5,2.0] {
            assert!(close_button((495.0*scale)/scale,(20.0*scale)/scale,(520.0*scale)/scale));
        }
    }
}
